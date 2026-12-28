import { Injectable } from '@angular/core';
import { BehaviorSubject, Observable, of } from 'rxjs';
import { Movie } from '../movies/movie-api';
import { Showtime } from './showtime-api';
import { BarProduct, ProductSize, ProductExtra } from '../bar/bar-api';

@Injectable({
  providedIn: 'root'
})
export class CartStore {
  private cartItems: CartItem[] = [];
  private cartSubject = new BehaviorSubject<CartItem[]>([]);
  public cart$ = this.cartSubject.asObservable();
  private totalSubject = new BehaviorSubject<number>(0);

  constructor() {
    this.loadCartFromStorage();
  }

  // ==================== MÉTODOS PRINCIPALES ====================

  getCartItems(): CartItem[] {
    return this.cartItems;
  }

  //  Manejar precios VIP correctamente
  addToCart(item: any): Observable<boolean> {
    try {
      if (item.tipo === 'pelicula' || (item.pelicula && item.funcion)) {
        const asientosSeleccionados = item.asientosSeleccionados || [];
        const asientosInfo = item.asientosInfo || [];
        const precioTotalReal = item.precioTotalReal;

        return this.addMovieToCartValidated(
          item.pelicula,
          item.funcion,
          item.cantidad || 1,
          asientosSeleccionados,
          asientosInfo,
          precioTotalReal
        );
      } else if (item.tipo === 'bar' || item.producto) {
        return this.addBarProductToCartValidated(item);
      } else {
        console.error('Tipo de item no reconocido:', item);
        return of(false);
      }
    } catch (error) {
      console.error('Error al agregar al carrito:', error);
      return of(false);
    }
  }

  //  AGREGAR PELÍCULA CON PRECIOS VIP
  private addMovieToCartValidated(
    pelicula: Movie,
    funcion: Showtime,
    cantidad = 1,
    asientosSeleccionados?: string[],
    asientosInfo?: any[],
    precioTotalReal?: number
  ): Observable<boolean> {
    return new Observable((observer) => {
      // Validar disponibilidad
      if (funcion.asientosDisponibles < cantidad) {
        console.error('No hay suficientes asientos disponibles');
        observer.next(false);
        observer.complete();
        return;
      }

      // Verificar si ya existe el item exacto
      const existingItem = this.cartItems.find(
        (item) =>
          item.tipo === 'pelicula' &&
          item.pelicula?.id === pelicula.id &&
          item.funcion?.id === funcion.id &&
          JSON.stringify(item.asientosSeleccionados) === JSON.stringify(asientosSeleccionados)
      );

      if (existingItem) {
        observer.next(false);
        observer.complete();
        return;
      }

      //  CÁLCULO DE PRECIOS
      let precioUnitario: number;
      let subtotal: number;

      if (precioTotalReal && cantidad > 0) {
        //  USAR PRECIO REAL CALCULADO DESDE LOS ASIENTOS SELECCIONADOS
        subtotal = precioTotalReal;
        precioUnitario = precioTotalReal / cantidad;
      } else {
        //  FALLBACK: Usar precio de la función
        precioUnitario = funcion.precio;
        subtotal = funcion.precio * cantidad;
      }

      // Crear nuevo item con precios correctos
      const cartItem: CartItem = {
        id: this.generateId(),
        tipo: 'pelicula',
        pelicula: pelicula,
        funcion: funcion,
        cantidad: cantidad,
        precio: precioUnitario, //  PRECIO UNITARIO CORRECTO
        subtotal: subtotal, //  SUBTOTAL CORRECTO
        asientosSeleccionados: asientosSeleccionados || [],
        asientosInfo: asientosInfo || [] //  INFORMACIÓN DETALLADA DE ASIENTOS
      };

      this.cartItems.push(cartItem);

      this.updateCart();
      observer.next(true);
      observer.complete();
    });
  }

  // AGREGAR PRODUCTO DEL BAR (SIN CAMBIOS)
  private addBarProductToCartValidated(item: any): Observable<boolean> {
    return new Observable((observer) => {
      const producto = item.producto;
      const cantidad = item.cantidad || 1;
      const opciones = item.opciones || {};

      // Validar disponibilidad del producto
      if (!producto.disponible) {
        observer.next(false);
        observer.complete();
        return;
      }

      // Crear clave única para identificar el item exacto
      const itemKey = this.generateBarItemKey(producto, opciones);

      // Verificar si ya existe el item exacto
      const existingItem = this.cartItems.find(
        (cartItem) => cartItem.tipo === 'bar' && cartItem.barProduct?.id === producto.id && cartItem.itemKey === itemKey
      );

      if (existingItem) {
        // Si existe, aumentar cantidad (máximo 10 por producto)
        const nuevaCantidad = existingItem.cantidad + cantidad;
        if (nuevaCantidad <= 10) {
          existingItem.cantidad = nuevaCantidad;
          existingItem.subtotal = existingItem.precio * existingItem.cantidad;
        } else {
          observer.next(false);
          observer.complete();
          return;
        }
      } else {
        // Si no existe, crear nuevo item
        const cartItem: CartItem = {
          id: this.generateId(),
          tipo: 'bar',
          barProduct: producto,
          barOptions: opciones,
          itemKey: itemKey,
          cantidad: cantidad,
          precio: item.precioTotal / cantidad,
          subtotal: item.precioTotal,
          nombre: this.generateBarItemName(producto, opciones)
        };
        this.cartItems.push(cartItem);
      }

      this.updateCart();
      observer.next(true);
      observer.complete();
    });
  }

  // ==================== MÉTODOS DE GESTIÓN ====================

  removeFromCart(itemId: string): void {
    this.cartItems = this.cartItems.filter((item) => item.id !== itemId);
    this.updateCart();
  }

  updateQuantity(itemId: string, nuevaCantidad: number): void {
    const item = this.cartItems.find((item) => item.id === itemId);
    if (item) {
      if (nuevaCantidad <= 0) {
        this.removeFromCart(itemId);
      } else {
        // Validar límites
        const maxQuantity = item.tipo === 'pelicula' ? item.funcion?.asientosDisponibles || 20 : 10;

        item.cantidad = Math.min(nuevaCantidad, maxQuantity);

        //  RECALCULAR SUBTOTAL MANTENIENDO PRECIO UNITARIO CORRECTO
        item.subtotal = item.precio * item.cantidad;

        this.updateCart();
      }
    }
  }

  clearCart(): void {
    this.cartItems = [];
    this.updateCart();
  }

  // ==================== MÉTODOS DE CONSULTA ====================

  getTotal(): number {
    const total = this.cartItems.reduce((total, item) => total + item.subtotal, 0);
    return total;
  }

  getTotalItems(): number {
    return this.cartItems.reduce((total, item) => total + item.cantidad, 0);
  }

  isInCart(tipo: string, itemId: number | string): boolean {
    if (tipo === 'pelicula') {
      return this.cartItems.some((item) => item.tipo === 'pelicula' && item.pelicula?.id === itemId);
    } else if (tipo === 'bar') {
      return this.cartItems.some((item) => item.tipo === 'bar' && item.barProduct?.id === itemId);
    }
    return false;
  }

  getItemQuantity(tipo: string, itemId: number | string): number {
    const items = this.cartItems.filter((item) => {
      if (tipo === 'pelicula') {
        return item.tipo === 'pelicula' && item.pelicula?.id === itemId;
      } else if (tipo === 'bar') {
        return item.tipo === 'bar' && item.barProduct?.id === itemId;
      }
      return false;
    });

    return items.reduce((total, item) => total + item.cantidad, 0);
  }

  // ==================== MÉTODOS AUXILIARES ====================

  private generateBarItemKey(producto: BarProduct, opciones: any): string {
    let key = `bar_${producto.id}`;

    if (opciones.tamano) {
      key += `_size_${opciones.tamano.nombre}`;
    }

    if (opciones.extras && opciones.extras.length > 0) {
      const extrasKey = opciones.extras
        .map((extra: ProductExtra) => extra.nombre)
        .sort()
        .join('_');
      key += `_extras_${extrasKey}`;
    }

    return key;
  }

  private generateBarItemName(producto: BarProduct, opciones: any): string {
    let nombre = producto.nombre;

    if (opciones.tamano) {
      nombre += ` (${opciones.tamano.nombre})`;
    }

    if (opciones.extras && opciones.extras.length > 0) {
      const extras = opciones.extras.map((extra: ProductExtra) => extra.nombre).join(', ');
      nombre += ` + ${extras}`;
    }

    return nombre;
  }

  private updateCart(): void {
    this.cartSubject.next([...this.cartItems]);
    this.totalSubject.next(this.getTotal());
    this.saveCartToStorage();
  }

  private saveCartToStorage(): void {
    try {
      localStorage.setItem('movieCart', JSON.stringify(this.cartItems));
    } catch (error) {
      console.error('Error guardando carrito:', error);
    }
  }

  private loadCartFromStorage(): void {
    const savedCart = localStorage.getItem('movieCart');
    if (savedCart) {
      try {
        const items: CartItem[] = JSON.parse(savedCart);
        this.cartItems = items.some((item) => this.usaNombresAnteriores(item)) ? [] : items;
        this.updateCart();
      } catch (error) {
        console.error('Error cargando carrito:', error);
        this.cartItems = [];
      }
    }
  }

  /** Guardado cuando la API todavía nombraba los campos como la base de datos */
  private usaNombresAnteriores(item: CartItem): boolean {
    return 'asientos_seleccionados' in item || (!!item.barProduct && !('esCombo' in item.barProduct));
  }

  private generateId(): string {
    return Date.now().toString() + Math.random().toString(36).substr(2, 9);
  }
}

// ==================== INTERFACES ====================

export interface CartItem {
  id: string;
  tipo: 'pelicula' | 'bar';

  // Para películas
  pelicula?: Movie;
  funcion?: Showtime;
  asientosSeleccionados?: string[];
  asientosInfo?: any[]; //  INFORMACIÓN DETALLADA DE ASIENTOS

  // Para productos del bar
  barProduct?: BarProduct;
  barOptions?: {
    tamano?: ProductSize;
    extras?: ProductExtra[];
    notas?: string;
  };
  itemKey?: string;
  nombre?: string;

  // Propiedades comunes
  cantidad: number;
  precio: number; //  PRECIO UNITARIO REAL (puede ser promedio para películas)
  subtotal: number; //  SUBTOTAL REAL CALCULADO
}
