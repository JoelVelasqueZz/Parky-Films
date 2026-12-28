import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, of, throwError } from 'rxjs';
import { catchError, map } from 'rxjs/operators';

import { environment } from '../../../environments/environment';
import { ApiResponse } from '../../core/http/api-response';
import { ProductExtra, ProductSize } from '../bar/bar-api';
import { CartItem } from './cart-store';

export interface Availability {
  available: boolean;
  items: unknown[];
  errors: string[];
}

export interface PointsDiscount {
  puntosAplicados: number;
  descuento: number;
  nuevoTotal: number;
}

export interface PaymentData {
  nombreCliente: string;
  emailCliente: string;
  telefonoCliente?: string;
  metodoPago: 'tarjeta' | 'paypal';
  cartItems: CartItem[];
  paypal?: {
    transactionId: string;
    payerId: string;
    status: string;
  };
}

export interface PaymentResult {
  orderId: string;
  total: number;
  fechaCreacion: string;
  puntos: {
    ganados: number;
    total: number;
  } | null;
}

export interface CheckoutData {
  user: {
    id: number;
    points: number;
  };
  cart: {
    items: unknown[];
    summary: {
      totalItems: number;
      totalPeliculas: number;
      totalProductosBar: number;
    };
  };
  totals: OrderTotals;
  points: {
    available: number;
    toEarn: number;
    value: number;
  };
  paymentMethods: string[];
}

export interface Order {
  id: string;
  total: number;
  subtotal: number;
  impuestos?: number;
  estado: 'pendiente' | 'completada' | 'cancelada' | 'reembolsada';
  metodoPago: string;
  fechaCreacion: string;
  totalEntradas: number;
  totalProductosBar: number;
}

export interface OrderDetails extends Order {
  impuestos: number;
  cargoServicio: number;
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

export interface OrderTotals {
  subtotal: number;
  serviceFee: number;
  taxes: number;
  total: number;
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
  extrasSeleccionados: ProductExtra[];
  notas: string;
}

@Injectable({ providedIn: 'root' })
export class OrderApi {
  private http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/orders`;

  // Pago

  initializeCheckout(items: CartItem[]): Observable<CheckoutData> {
    return this.post<CheckoutData>('checkout/initialize', { cartItems: items.map(toCheckoutLine) });
  }

  /** Si no se puede comprobar, se da por no disponible */
  validateAvailability(items: CartItem[]): Observable<Availability> {
    return this.post<Availability>('checkout/validate', { cartItems: items.map(toCheckoutLine) }).pipe(
      catchError((error) => {
        console.error('Error al validar disponibilidad:', error);
        return of({ available: false, items: [], errors: ['Error de conexión'] });
      })
    );
  }

  applyPoints(puntosAUsar: number, total: number): Observable<PointsDiscount> {
    return this.post<PointsDiscount>('checkout/apply-points', { puntosAUsar, total });
  }

  processPayment(payment: PaymentData): Observable<PaymentResult> {
    return this.post<PaymentResult>('checkout/process', payment);
  }

  // Pedidos

  getUserOrders(page = 1, limit = 20): Observable<Order[]> {
    return this.http.get<ApiResponse<Order[]>>(this.url, { params: { page, limit } }).pipe(
      map(({ data }) => data),
      catchError((error) => {
        console.error('Error al obtener órdenes:', error);
        return throwError(() => error);
      })
    );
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

  cancelOrder(orderId: string): Observable<boolean> {
    return this.post(`${orderId}/cancel`, {}).pipe(
      map(() => true),
      catchError((error) => {
        console.error('Error al cancelar orden:', error);
        return of(false);
      })
    );
  }

  getStatusText(estado: string): string {
    const texts: Record<string, string> = {
      completada: 'Completada',
      pendiente: 'Pendiente',
      cancelada: 'Cancelada',
      reembolsada: 'Reembolsada'
    };

    return texts[estado] || estado;
  }

  canCancelOrder(order: Order): boolean {
    return order.estado === 'pendiente';
  }

  getTotalItems(order: Order): number {
    const totalEntradas = order.totalEntradas || 0;
    const totalProductosBar = order.totalProductosBar || 0;

    return totalEntradas + totalProductosBar;
  }

  formatDate(dateString: string): string {
    return new Date(dateString).toLocaleDateString('es-ES', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  formatCurrency(amount: number): string {
    return new Intl.NumberFormat('es-US', {
      style: 'currency',
      currency: 'USD'
    }).format(amount);
  }

  private post<T>(path: string, body: unknown): Observable<T> {
    return this.http.post<ApiResponse<T>>(`${this.url}/${path}`, body).pipe(map(({ data }) => data));
  }
}

/** Lo que la API necesita de cada línea para comprobar precios y existencias */
function toCheckoutLine(item: CartItem) {
  const { tipo, cantidad, precio, pelicula, funcion, barProduct, barOptions } = item;
  const line = { tipo, cantidad, precio };

  if (tipo === 'pelicula' && pelicula && funcion) {
    return {
      ...line,
      pelicula: { id: pelicula.id, titulo: pelicula.titulo, poster: pelicula.poster },
      funcion: {
        id: funcion.id,
        fecha: funcion.fecha,
        hora: funcion.hora,
        sala: funcion.sala,
        precio: funcion.precio
      },
      ...('asientosSeleccionados' in item && { asientosSeleccionados: item.asientosSeleccionados || [] })
    };
  }

  if (tipo === 'bar' && barProduct) {
    return {
      ...line,
      productoId: barProduct.id,
      barProduct: {
        id: barProduct.id,
        nombre: barProduct.nombre,
        categoria: barProduct.categoria,
        precio: barProduct.precio
      },
      ...(barOptions && {
        barOptions: { tamano: barOptions.tamano, extras: barOptions.extras, notas: barOptions.notas }
      })
    };
  }

  return line;
}
