import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';

import { environment } from '../../../environments/environment';
import { ApiResponse } from '../../core/http/api-response';

export type BarOrderState = 'pagado' | 'preparando' | 'listo' | 'entregado' | 'no_retirado' | 'cancelado';

/** Un pedido del bar. No lleva datos de quien compró: en el mostrador se identifica por el número de compra */
export interface BarOrder {
  ordenId: string;
  estado: BarOrderState;
  /** Para qué día es: el de la función, o el que se eligió */
  dia: string;
  /** «2 × Canguil (Grande), 1 × Agua» */
  productos: string;
}

export interface BarScreen {
  codigo: string;
  url: string;
  qr: string;
  /** Cuánto falta para que cambie */
  segundos: number;
}

export type PurchaseScanResult = 'iniciado' | 'otro_dia' | 'cancelada' | 'sin_snacks' | 'falsa' | BarOrderState;

/** Lo que dice el servidor del QR de una compra. Si era para hoy y no estaba pedido, lo empieza */
export interface PurchaseScan {
  resultado: PurchaseScanResult;
  pedido?: BarOrder;
}

export const BAR_STATE_TEXT: Record<BarOrderState, string> = {
  pagado: 'Pagado',
  preparando: 'Preparando',
  listo: 'Listo para retirar',
  entregado: 'Entregado',
  no_retirado: 'No retirado',
  cancelado: 'Cancelado'
};

export const BAR_STATE_CLASS: Record<BarOrderState, string> = {
  pagado: 'alerta',
  preparando: 'alerta',
  listo: 'ok',
  entregado: 'ok',
  no_retirado: 'mal',
  cancelado: 'mal'
};

/** Se muestra antes de pagar y junto al pedido */
export const PICKUP_RULE = 'Si no lo retiras, no se devuelve el dinero.';

@Injectable({ providedIn: 'root' })
export class BarOrderApi {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/bar-orders`;

  mine(): Observable<BarOrder[]> {
    return this.http.get<ApiResponse<BarOrder[]>>(`${this.url}/mine`).pipe(map((r) => r.data));
  }

  /** Pide que preparen lo de hoy, con el código de la pantalla del bar */
  request(codigo: string): Observable<unknown> {
    return this.http.post(`${this.url}/request`, { codigo });
  }

  queue(): Observable<BarOrder[]> {
    return this.http.get<ApiResponse<BarOrder[]>>(this.url).pipe(map((r) => r.data));
  }

  scan(codigo: string): Observable<PurchaseScan> {
    return this.http.post<ApiResponse<PurchaseScan>>(`${this.url}/scan`, { codigo }).pipe(map((r) => r.data));
  }

  advance(ordenId: string, estado: BarOrderState): Observable<unknown> {
    return this.http.patch(`${this.url}/${ordenId}`, { estado });
  }

  screen(): Observable<BarScreen> {
    return this.http.get<ApiResponse<BarScreen>>(`${this.url}/screen`).pipe(map((r) => r.data));
  }
}
