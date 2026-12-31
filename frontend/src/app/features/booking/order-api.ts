import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, of } from 'rxjs';
import { catchError, map } from 'rxjs/operators';

import { environment } from '../../../environments/environment';
import { ApiResponse } from '../../core/http/api-response';
import { Billing } from '../account/account-api';
import { ProductExtra, ProductSize } from '../bar/bar-api';
import { Saving } from '../promotions/promotion-api';
import { TicketType } from './tickets';
import { BarOrderState } from '../bar/bar-order-api';

export interface Order {
  id: string;
  total: number;
  subtotal: number;
  estado: 'pendiente' | 'completada' | 'cancelada' | 'reembolsada';
  metodoPago: string;
  fechaCreacion: string;
  totalEntradas: number;
  totalProductosBar: number;
  /** De la función comprada; `null` si solo se compró del bar */
  peliculaTitulo: string | null;
  peliculaPoster: string | null;
  funcionFecha: string | null;
  funcionHora: string | null;
  funcionSala: string | null;
  /** «1 × Canguil, 2 × Agua»; `null` si no hay productos del bar */
  productos: string | null;
  /** La función todavía no termina */
  porAsistir: boolean;
  /** Falta más de una hora (o lo que diga la configuración) para la función */
  cancelable: boolean;
  reembolsoMonto: number | null;
  reembolsoEstado: 'pendiente' | 'completado' | null;
  canceladaPorCine?: boolean;
  /** El cine movió la función y falta responder */
  cambioPendiente?: boolean;
}

export interface ScheduleSlot {
  fecha: string;
  hora: string;
  sala: string;
}

/** El último cambio de horario de la función comprada */
export interface ShowtimeMove {
  respuesta: 'aceptado' | 'reembolsado' | null;
  antes: ScheduleSlot;
  despues: ScheduleSlot;
  motivo: string;
}

export interface OrderDetails extends Order {
  impuestos: number;
  cargoServicio: number;
  puntosUsados: number;
  descuentoPuntos: number;
  /** Ya están descontadas de los precios */
  promociones?: Saving[];
  fechaCancelacion: string | null;
  /** Lo que se muestra en la entrada. `null` en compras del bar, canceladas o anteriores al código */
  codigoEntrada: string | null;
  /** El QR de ese código, como imagen */
  codigoQr: string | null;
  cambio?: ShowtimeMove | null;
  /** Cómo va lo del bar; `null` si no hay nada que retirar */
  pedidoBar?: { estado: BarOrderState; dia: string; codigoQr?: string | null } | null;
  /** Sin datos, la factura fue a «Consumidor final» */
  facturacion?: Billing | null;
  emailCliente: string;
  nombreCliente: string;
  telefonoCliente?: string;
  itemsPeliculas: TicketOrderItem[];
  itemsBar: BarOrderItem[];
}

export interface OrderStats {
  totalOrdenes: number;
  ordenesCompletadas: number;
  ordenesPendientes: number;
  ordenesCanceladas: number;
  totalIngresos: number;
  ticketPromedio: number;
}

/** Lo que pasa al cancelar, para mostrarlo antes de confirmar */
export interface Cancellation {
  permitida: boolean;
  motivo: string | null;
  minutosAntes: number;
  metodoPago: string;
  reembolso: number;
  puntosDevueltos: number;
  puntosRetirados: number;
  puntosFaltantes: number;
}

export interface TicketOrderItem {
  id: number;
  funcionId: string;
  peliculaTitulo: string;
  funcionSala: string;
  funcionFecha: string | null;
  funcionHora: string | null;
  funcionPrecio: number;
  cantidad: number;
  precioUnitario: number;
  subtotal: number;
  asientosSeleccionados: string[];
  tipoAsiento: 'estandar' | 'vip';
  tipoEntrada: TicketType;
}

export interface BarOrderItem {
  id: number;
  productoId: number;
  productoNombre: string;
  productoCategoria: string;
  productoImagen?: string;
  productoPrecio: number;
  cantidad: number;
  precioUnitario: number;
  subtotal: number;
  tamanoSeleccionado: ProductSize | null;
  extrasSeleccionados: ProductExtra[] | null;
  notas: string | null;
}

export type OrderKind = 'entradas' | 'bar';

@Injectable({ providedIn: 'root' })
export class OrderApi {
  private http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/orders`;

  /** Sin `kind`, todas. Una compra con entradas y productos sale en los dos tipos */
  getUserOrders(
    page = 1,
    limit = 20,
    kind?: OrderKind,
    status?: Order['estado']
  ): Observable<{ orders: Order[]; hasMore: boolean }> {
    return this.http
      .get<ApiResponse<Order[]> & { pagination: { hasMore: boolean } }>(this.url, {
        params: { page, limit, ...(kind && { tipo: kind }), ...(status && { estado: status }) }
      })
      .pipe(map(({ data, pagination }) => ({ orders: data, hasMore: pagination.hasMore })));
  }

  getOrderById(orderId: string): Observable<OrderDetails | null> {
    return this.http.get<ApiResponse<OrderDetails>>(`${this.url}/${orderId}`).pipe(
      map(({ data }) => data),
      catchError((error) => {
        console.error('Error al obtener orden:', error);
        return of(null);
      })
    );
  }

  getOrderStats(): Observable<OrderStats> {
    return this.http.get<ApiResponse<OrderStats>>(`${this.url}/stats`).pipe(
      map(({ data }) => data),
      catchError((error) => {
        console.error('Error al obtener estadísticas de órdenes:', error);
        return of({
          totalOrdenes: 0,
          ordenesCompletadas: 0,
          ordenesPendientes: 0,
          ordenesCanceladas: 0,
          totalIngresos: 0,
          ticketPromedio: 0
        });
      })
    );
  }

  getCancellation(orderId: string): Observable<Cancellation> {
    return this.http
      .get<ApiResponse<Cancellation>>(`${this.url}/${orderId}/cancellation`)
      .pipe(map(({ data }) => data));
  }

  /** Respuesta a un cambio de horario */
  answerChange(orderId: string, respuesta: 'aceptar' | 'reembolso'): Observable<unknown> {
    return this.http.post(`${this.url}/${orderId}/change-response`, { respuesta });
  }

  /** `expectedRefund`: el reembolso que se mostró. Si cambió, el servidor no cancela y avisa */
  cancelOrder(orderId: string, expectedRefund: number): Observable<{ reembolsoEstado: Order['reembolsoEstado'] }> {
    return this.http
      .post<ApiResponse<{ reembolsoEstado: Order['reembolsoEstado'] }>>(`${this.url}/${orderId}/cancel`, {
        reembolsoEsperado: expectedRefund
      })
      .pipe(map(({ data }) => data));
  }
}
