import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

import { environment } from '../../../environments/environment';
import { ApiResponse } from '../../core/http/api-response';

export interface Promotion {
  clave: string;
  /** Sobre qué descuenta */
  tipo: 'entradas' | 'bar';
  nombre: string;
  /** Lo que se ahorra, en dos o tres palabras */
  resumen: string;
  descripcion: string;
  /** 1 lunes … 7 domingo; `null` si vale cualquier día */
  dias: number[] | null;
  hoy: boolean;
  /** El combo que lleva el descuento, si es de uno */
  productoId: number | null;
  imagen: string | null;
}

export interface AdminPromotion extends Promotion {
  activa: boolean;
  /** Activa y con lo que necesita para usarse */
  vigente: boolean;
  pideProducto: boolean;
}

/** Lo que ahorró una promoción en una compra */
export interface Saving {
  clave: string;
  nombre: string;
  ahorro: number;
}

@Injectable({ providedIn: 'root' })
export class PromotionApi {
  private http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/promotions`;

  /** Las que se pueden usar ahora */
  getCurrent(): Observable<Promotion[]> {
    return this.http.get<ApiResponse<Promotion[]>>(this.url).pipe(map(({ data }) => data));
  }

  getAll(): Observable<AdminPromotion[]> {
    return this.http.get<ApiResponse<AdminPromotion[]>>(`${this.url}/admin`).pipe(map(({ data }) => data));
  }

  update(clave: string, changes: { activa?: boolean; productoId?: number }): Observable<AdminPromotion> {
    return this.http.put<ApiResponse<AdminPromotion>>(`${this.url}/${clave}`, changes).pipe(map(({ data }) => data));
  }
}
