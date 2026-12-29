import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, of } from 'rxjs';
import { catchError, map } from 'rxjs/operators';

import { environment } from '../../../environments/environment';
import { ApiResponse } from '../../core/http/api-response';

export interface BarProduct {
  id: number;
  nombre: string;
  descripcion: string;
  precio: number;
  categoria: string;
  imagen: string | null;
  disponible: boolean;
  esCombo: boolean;
  descuento?: number;
  /** Unidades que quedan; `null` si no se cuentan */
  existencias?: number | null;
  eliminado?: boolean;
  fechaCreacion?: string;
  fechaActualizacion?: string;
  tamanos?: ProductSize[];
  extras?: ProductExtra[];
  comboItems?: ComboItem[];
}

export interface ProductSize {
  id?: number;
  nombre: string;
  precio: number;
}

export interface ProductExtra {
  id?: number;
  nombre: string;
  precio: number;
}

export interface ComboItem {
  id?: number;
  itemNombre: string;
}

export interface CategoryCount {
  categoria: string;
  totalProductos: number;
}

/** Datos para crear o cambiar un producto */
export interface BarProductData {
  nombre: string;
  descripcion: string;
  precio: number;
  categoria: string;
  imagen?: string;
  disponible?: boolean;
  esCombo?: boolean;
  descuento?: number;
  existencias?: number | null;
  tamanos?: Omit<ProductSize, 'id'>[];
  extras?: Omit<ProductExtra, 'id'>[];
  comboItems?: Omit<ComboItem, 'id'>[];
}

export const hasOptions = (product: BarProduct): boolean => !!(product.tamanos?.length || product.extras?.length);

/** Solo los combos llevan descuento */
export const hasDiscount = (product: BarProduct): boolean => product.esCombo && !!product.descuento;

/** No se puede pedir: se sacó de la venta o no quedan unidades */
export const isSoldOut = (product: BarProduct): boolean => !product.disponible || product.existencias === 0;

export const finalPrice = (product: BarProduct): number =>
  hasDiscount(product) ? product.precio - product.descuento! : product.precio;

@Injectable({ providedIn: 'root' })
export class BarApi {
  private http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/bar`;

  getAll(): Observable<BarProduct[]> {
    return this.http.get<ApiResponse<BarProduct[]>>(this.url).pipe(map(({ data }) => data.map(toProduct)));
  }

  getById(id: number): Observable<BarProduct> {
    return this.http.get<ApiResponse<BarProduct>>(`${this.url}/${id}`).pipe(map(({ data }) => toProduct(data)));
  }

  /** Vacía si falla: la carta se muestra igual, sin filtros por categoría */
  getCategories(): Observable<string[]> {
    return this.http.get<ApiResponse<CategoryCount[]>>(`${this.url}/categories`).pipe(
      map(({ data }) => data.map((category) => category.categoria)),
      catchError(() => of([]))
    );
  }

  create(product: BarProductData): Observable<BarProduct> {
    const body = {
      ...toPayload(product),
      imagen: product.imagen || undefined,
      disponible: product.disponible !== false,
      esCombo: Boolean(product.esCombo),
      tamanos: product.tamanos || [],
      extras: product.extras || [],
      comboItems: product.comboItems || []
    };
    return this.http.post<ApiResponse<BarProduct>>(this.url, body).pipe(map(({ data }) => toProduct(data)));
  }

  update(id: number, product: Partial<BarProductData>): Observable<BarProduct> {
    return this.http
      .put<ApiResponse<BarProduct>>(`${this.url}/${id}`, toPayload(product))
      .pipe(map(({ data }) => toProduct(data)));
  }

  toggleAvailability(id: number): Observable<BarProduct> {
    return this.http
      .patch<ApiResponse<BarProduct>>(`${this.url}/${id}/toggle-disponibilidad`, {})
      .pipe(map(({ data }) => toProduct(data)));
  }

  delete(id: number): Observable<unknown> {
    return this.http.delete(`${this.url}/${id}`);
  }

  validate(product: Partial<BarProduct>): { valid: boolean; errors: string[] } {
    const errors: string[] = [];

    if (!product.nombre?.trim()) errors.push('El nombre es requerido');
    if (!product.descripcion?.trim()) errors.push('La descripción es requerida');
    if (!product.categoria?.trim()) errors.push('La categoría es requerida');
    if (!product.precio || Number(product.precio) <= 0) errors.push('El precio debe ser mayor a 0');

    return { valid: errors.length === 0, errors };
  }
}

const toProduct = (product: BarProduct): BarProduct => ({
  ...product,
  imagen: product.imagen || 'canguil.svg',
  descuento: product.descuento ?? undefined,
  tamanos: product.tamanos ?? [],
  extras: product.extras ?? [],
  comboItems: product.comboItems ?? []
});

/** Solo los campos que la API admite al guardar */
const toPayload = (product: Partial<BarProductData>): Partial<BarProductData> => {
  const { nombre, descripcion, precio, categoria, imagen, disponible, esCombo, descuento, existencias } = product;
  const { tamanos, extras, comboItems } = product;
  return {
    nombre,
    descripcion,
    precio,
    categoria,
    imagen,
    disponible,
    esCombo,
    descuento,
    existencias,
    tamanos,
    extras,
    comboItems
  };
};
