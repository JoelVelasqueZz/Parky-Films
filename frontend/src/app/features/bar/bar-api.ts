import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { BehaviorSubject, Observable, throwError } from 'rxjs';
import { map, catchError } from 'rxjs/operators';
import { AuthSession } from '../../core/auth/auth-session';
import { Toaster } from '../../shared/toast/toaster';
import { environment } from '../../../environments/environment';
import { errorMessage } from '../../core/http/api-error';

// ==================== INTERFACES (mantener todas las existentes) ====================
export interface ProductoBar {
  id: number;
  nombre: string;
  descripcion: string;
  precio: number;
  categoria: string;
  imagen: string | null;
  disponible: boolean;
  esCombo: boolean;
  descuento?: number;
  eliminado?: boolean;
  fechaCreacion?: string;
  fechaActualizacion?: string;
  tamanos?: TamañoProducto[];
  extras?: ExtraProducto[];
  comboItems?: ComboItem[];
}

export interface TamañoProducto {
  id?: number;
  nombre: string;
  precio: number;
}

export interface ExtraProducto {
  id?: number;
  nombre: string;
  precio: number;
}

export interface ComboItem {
  id?: number;
  itemNombre: string;
}

export interface CategoriaCount {
  categoria: string;
  totalProductos: number;
}

export interface APIResponse<T> {
  data: T;
}

export interface ProductoCreateRequest {
  nombre: string;
  descripcion: string;
  precio: number;
  categoria: string;
  imagen?: string;
  disponible?: boolean;
  esCombo?: boolean;
  descuento?: number;
  tamanos?: Omit<TamañoProducto, 'id'>[];
  extras?: Omit<ExtraProducto, 'id'>[];
  comboItems?: Omit<ComboItem, 'id'>[];
}

@Injectable({
  providedIn: 'root'
})
export class BarApi {
  private http = inject(HttpClient);
  private authService = inject(AuthSession);
  private toastService = inject(Toaster);

  private readonly API_URL = `${environment.apiUrl}/bar`;

  // Cache local
  private productosSubject = new BehaviorSubject<ProductoBar[]>([]);

  private categoriasSubject = new BehaviorSubject<string[]>([]);

  private productosCache: ProductoBar[] = [];
  private categoriasCache: string[] = [];

  constructor() {
    this.cargarProductosIniciales();
  }

  // ==================== MÉTODOS DE LOG CONTROLADOS ====================

  // ==================== MÉTODOS PRINCIPALES ====================

  getProductos(): ProductoBar[] {
    if (this.productosCache.length === 0) {
      this.cargarProductosDesdeAPI();
    }
    return this.productosCache;
  }

  getProductosObservable(): Observable<ProductoBar[]> {
    return this.http.get<APIResponse<ProductoBar[]>>(this.API_URL).pipe(
      map(({ data }) => {
        this.productosCache = this.adaptarProductosDesdeAPI(data);
        this.productosSubject.next(this.productosCache);
        return this.productosCache;
      }),
      catchError((error) => {
        if (error.status === 404) {
          this.productosCache = [];
          this.productosSubject.next(this.productosCache);
          return [];
        }

        return this.handleError('Error al cargar productos')(error);
      })
    );
  }

  getProducto(id: number): ProductoBar | null {
    return this.productosCache.find((p) => p.id === id) || null;
  }

  getProductoDesdeAPI(id: number): Observable<ProductoBar> {
    return this.http.get<APIResponse<ProductoBar>>(`${this.API_URL}/${id}`).pipe(
      map(({ data }) => this.adaptarProductoDesdeAPI(data)),
      catchError(this.handleError(`Error al obtener producto ${id}`))
    );
  }

  getCategoriasObservable(): Observable<CategoriaCount[]> {
    return this.http.get<APIResponse<CategoriaCount[]>>(`${this.API_URL}/categories`).pipe(
      map(({ data }) => {
        this.categoriasCache = ['Todas', ...data.map((cat) => cat.categoria)];
        this.categoriasSubject.next(this.categoriasCache);
        return data;
      }),
      catchError(() => {
        this.categoriasCache = ['Todas', 'bebidas', 'snacks', 'dulces', 'combos', 'helados', 'comida'];
        this.categoriasSubject.next(this.categoriasCache);
        return [];
      })
    );
  }

  addProducto(producto: ProductoCreateRequest): Observable<boolean> {
    if (!this.authService.isAdmin()) {
      return throwError(() => new Error('No tienes permisos de administrador'));
    }

    const productoParaEnviar: any = {
      nombre: producto.nombre,
      descripcion: producto.descripcion,
      precio: producto.precio,
      categoria: producto.categoria,
      disponible: producto.disponible !== false,
      esCombo: Boolean(producto.esCombo)
    };

    if (producto.imagen) productoParaEnviar.imagen = producto.imagen;
    if (producto.descuento !== undefined) productoParaEnviar.descuento = producto.descuento;

    productoParaEnviar.tamanos = producto.tamanos || [];
    productoParaEnviar.extras = producto.extras || [];
    productoParaEnviar.comboItems = producto.comboItems || [];

    return this.http.post<APIResponse<ProductoBar>>(this.API_URL, productoParaEnviar).pipe(
      map(({ data }) => {
        const nuevoProducto = this.adaptarProductoDesdeAPI(data);
        this.productosCache.push(nuevoProducto);
        this.productosSubject.next(this.productosCache);

        this.toastService.showSuccess(`Producto "${nuevoProducto.nombre}" creado exitosamente`);
        return true;
      }),
      catchError((error) => {
        return this.handleError('Error al crear producto')(error);
      })
    );
  }

  toggleDisponibilidad(id: number): boolean {
    if (!this.authService.isAdmin()) {
      this.toastService.showError('No tienes permisos de administrador');
      return false;
    }

    this.http
      .patch<APIResponse<ProductoBar>>(`${this.API_URL}/${id}/toggle-disponibilidad`, {})
      .pipe(
        map(({ data }) => {
          const index = this.productosCache.findIndex((p) => p.id === id);
          if (index !== -1) {
            this.productosCache[index] = this.adaptarProductoDesdeAPI(data);
            this.productosSubject.next(this.productosCache);
          }

          const estado = data.disponible ? 'disponible' : 'no disponible';
          this.toastService.showSuccess(`Producto marcado como ${estado}`);
          return true;
        }),
        catchError(this.handleError('Error al cambiar disponibilidad'))
      )
      .subscribe();

    return true;
  }

  deleteProducto(id: number): boolean {
    if (!this.authService.isAdmin()) {
      this.toastService.showError('No tienes permisos de administrador');
      return false;
    }

    this.http
      .delete<APIResponse<any>>(`${this.API_URL}/${id}`)
      .pipe(
        map(() => {
          this.productosCache = this.productosCache.filter((p) => p.id !== id);
          this.productosSubject.next(this.productosCache);

          this.toastService.showSuccess('Producto eliminado exitosamente');
          return true;
        }),
        catchError(this.handleError('Error al eliminar producto'))
      )
      .subscribe();

    return true;
  }

  // ==================== MÉTODOS DE VALIDACIÓN ====================

  validateProductoData(producto: Partial<ProductoBar>): { valid: boolean; errors: string[] } {
    const errors: string[] = [];

    if (!producto.nombre || !String(producto.nombre).trim()) {
      errors.push('El nombre es requerido');
    }

    if (!producto.descripcion || !String(producto.descripcion).trim()) {
      errors.push('La descripción es requerida');
    }

    if (!producto.categoria || !String(producto.categoria).trim()) {
      errors.push('La categoría es requerida');
    }

    if (!producto.precio || Number(producto.precio) <= 0) {
      errors.push('El precio debe ser mayor a 0');
    }

    return {
      valid: errors.length === 0,
      errors
    };
  }

  // ==================== MÉTODOS AUXILIARES ====================

  tieneOpciones(producto: ProductoBar): boolean {
    return !!(producto.tamanos?.length || producto.extras?.length);
  }

  calcularPrecioConDescuento(producto: ProductoBar): number {
    if (producto.esCombo && producto.descuento) {
      return producto.precio - producto.descuento;
    }
    return producto.precio;
  }

  contarProductosPorCategoria(categoria: string): number {
    if (categoria === 'Todas') {
      return this.productosCache.length;
    }
    return this.productosCache.filter((p) => p.categoria.toLowerCase() === categoria.toLowerCase()).length;
  }

  // ==================== MÉTODOS PRIVADOS ====================

  private cargarProductosIniciales(): void {
    this.getProductosObservable().subscribe({
      error: () => {
        this.toastService.showWarning('Error al conectar con el servidor.');
      }
    });

    this.getCategoriasObservable().subscribe();
  }

  private cargarProductosDesdeAPI(): void {
    this.getProductosObservable().subscribe();
  }

  private adaptarProductosDesdeAPI(productos: any[]): ProductoBar[] {
    if (!productos || !Array.isArray(productos)) {
      return [];
    }

    return productos.map((p) => this.adaptarProductoDesdeAPI(p));
  }

  private adaptarProductoDesdeAPI(producto: any): ProductoBar {
    if (!producto) {
      return {} as ProductoBar;
    }

    return {
      id: producto.id || 0,
      nombre: producto.nombre || '',
      descripcion: producto.descripcion || '',
      precio: producto.precio || 0,
      categoria: producto.categoria || 'otros',
      imagen: producto.imagen || 'assets/bar/default.png',
      disponible: producto.disponible !== false,
      esCombo: Boolean(producto.esCombo),
      descuento: producto.descuento ?? undefined,
      eliminado: producto.eliminado || false,
      fechaCreacion: producto.fechaCreacion,
      fechaActualizacion: producto.fechaActualizacion,
      tamanos: this.limpiarDuplicadosCorrectamente(producto.tamanos || []),
      extras: this.limpiarDuplicadosCorrectamente(producto.extras || []),
      comboItems: this.limpiarDuplicadosCorrectamente(producto.comboItems || [])
    };
  }

  private limpiarDuplicadosCorrectamente<T extends { id?: number; nombre?: string; itemNombre?: string }>(
    items: T[]
  ): T[] {
    if (!Array.isArray(items) || items.length === 0) {
      return [];
    }

    const seen = new Set<string>();
    const result: T[] = [];

    for (const item of items) {
      const key = item.id ? `id-${item.id}` : `name-${item.nombre || item.itemNombre || JSON.stringify(item)}`;

      if (!seen.has(key)) {
        seen.add(key);
        result.push(item);
      }
    }

    return result;
  }

  private handleError(mensaje: string) {
    return (error: any): Observable<never> => {
      this.toastService.showError(errorMessage(error, error.message || mensaje));
      return throwError(() => error);
    };
  }

  // ==================== MÉTODOS ADICIONALES REQUERIDOS ====================

  updateProducto(id: number, producto: Partial<ProductoCreateRequest>): Observable<boolean> {
    if (!this.authService.isAdmin()) {
      return throwError(() => new Error('No tienes permisos de administrador'));
    }
    const url = `${this.API_URL}/${id}`;

    const productoParaEnviar: any = {};

    // Campos básicos
    if (producto.nombre !== undefined) productoParaEnviar.nombre = producto.nombre;
    if (producto.descripcion !== undefined) productoParaEnviar.descripcion = producto.descripcion;
    if (producto.precio !== undefined) productoParaEnviar.precio = producto.precio;
    if (producto.categoria !== undefined) productoParaEnviar.categoria = producto.categoria;
    if (producto.imagen !== undefined) productoParaEnviar.imagen = producto.imagen;
    if (producto.disponible !== undefined) productoParaEnviar.disponible = producto.disponible;
    if (producto.esCombo !== undefined) productoParaEnviar.esCombo = producto.esCombo;
    if (producto.descuento !== undefined) productoParaEnviar.descuento = producto.descuento;

    // Arrays
    if (producto.tamanos !== undefined) {
      productoParaEnviar.tamanos = producto.tamanos;
    }

    if (producto.extras !== undefined) {
      productoParaEnviar.extras = producto.extras;
    }

    if (producto.comboItems !== undefined) {
      productoParaEnviar.comboItems = producto.comboItems;
    }

    return this.http.put<APIResponse<ProductoBar>>(url, productoParaEnviar).pipe(
      map(({ data }) => {
        const index = this.productosCache.findIndex((p) => p.id === id);
        if (index !== -1) {
          this.productosCache[index] = this.adaptarProductoDesdeAPI(data);
          this.productosSubject.next(this.productosCache);
        }

        this.toastService.showSuccess(`Producto "${data.nombre}" actualizado exitosamente`);
        return true;
      }),
      catchError((error) => {
        return this.handleError('Error al actualizar producto')(error);
      })
    );
  }
}
