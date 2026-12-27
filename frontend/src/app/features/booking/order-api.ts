import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, of, throwError } from 'rxjs';
import { catchError, map } from 'rxjs/operators';
import { CartItem } from './cart-store';
import { environment } from '../../../environments/environment';
import { errorMessage } from '../../core/http/api-error';

@Injectable({
  providedIn: 'root'
})
export class OrderApi {
  private readonly API_URL = `${environment.apiUrl}/orders`;

  constructor(private http: HttpClient) {}

  // ==================== MÉTODOS DE CHECKOUT ====================

  /**
   * Inicializar proceso de checkout
   */
  initializeCheckout(cartItems: CartItem[]): Observable<CheckoutResponse> {
    const payload = { cartItems: this.formatCartItemsForAPI(cartItems) };

    return this.http.post<ApiResponse<CheckoutData>>(`${this.API_URL}/checkout/initialize`, payload).pipe(
      map((response) => {
        if (response.success) {
          return {
            success: true,
            data: response.data,
            message: 'Checkout inicializado'
          };
        }
        return {
          success: false,
          data: null,
          message: response.message || 'Error al inicializar checkout'
        };
      }),
      catchError((error) => {
        console.error('Error al inicializar checkout:', error);
        return of({
          success: false,
          data: null,
          message: errorMessage(error, 'Error de conexión')
        });
      })
    );
  }

  /**
   * Validar disponibilidad de items
   */
  validateAvailability(cartItems: CartItem[]): Observable<AvailabilityResponse> {
    const payload = { cartItems: this.formatCartItemsForAPI(cartItems) };

    return this.http.post<ApiResponse<any>>(`${this.API_URL}/checkout/validate`, payload).pipe(
      map((response) => ({
        success: response.success,
        available: response.data?.available || false,
        items: response.data?.items || [],
        errors: response.data?.errors || []
      })),
      catchError((error) => {
        console.error('Error al validar disponibilidad:', error);
        return of({
          success: false,
          available: false,
          items: [],
          errors: ['Error de conexión']
        });
      })
    );
  }

  /**
   * Aplicar puntos al checkout
   */
  applyPointsToCheckout(puntosAUsar: number, total: number): Observable<PointsApplicationResponse> {
    const payload = { puntosAUsar, total };

    return this.http.post<ApiResponse<any>>(`${this.API_URL}/checkout/apply-points`, payload).pipe(
      map((response) => {
        if (response.success) {
          return {
            success: true,
            puntosAplicados: response.data.puntosAplicados,
            descuento: response.data.descuento,
            nuevoTotal: response.data.nuevoTotal,
            message: 'Puntos aplicados correctamente'
          };
        }
        return {
          success: false,
          puntosAplicados: 0,
          descuento: 0,
          nuevoTotal: total,
          message: response.message || 'Error al aplicar puntos'
        };
      }),
      catchError((error) => {
        console.error('Error al aplicar puntos:', error);
        return of({
          success: false,
          puntosAplicados: 0,
          descuento: 0,
          nuevoTotal: total,
          message: errorMessage(error, 'Error al aplicar puntos')
        });
      })
    );
  }

  /**
   * Procesar pago final
   */
  processPayment(paymentData: PaymentData): Observable<PaymentResponse> {
    return this.http.post<ApiResponse<any>>(`${this.API_URL}/checkout/process`, paymentData).pipe(
      map((response) => {
        if (response.success) {
          return {
            success: true,
            orderId: response.data.orderId,
            total: response.data.total,
            fecha: response.data.fechaCreacion,
            puntos: response.data.puntos,
            confirmacion: response.data.confirmacion,
            message: response.message || 'Pago procesado exitosamente'
          };
        }
        return {
          success: false,
          orderId: '',
          total: 0,
          fecha: '',
          puntos: null,
          confirmacion: null,
          message: response.message || 'Error al procesar pago'
        };
      }),
      catchError((error) => {
        console.error('Error al procesar pago:', error);
        return of({
          success: false,
          orderId: '',
          total: 0,
          fecha: '',
          puntos: null,
          confirmacion: null,
          message: errorMessage(error, 'Error al procesar pago')
        });
      })
    );
  }

  // ==================== GESTIÓN DE ÓRDENES ====================

  /**
   * Obtener órdenes del usuario
   */
  getUserOrders(page = 1, limit = 20): Observable<Order[]> {
    const params = { page: page.toString(), limit: limit.toString() };

    return this.http.get<ApiResponse<Order[]>>(`${this.API_URL}`, { params }).pipe(
      map((response) => (response.success ? response.data : [])),
      catchError((error) => {
        console.error('Error al obtener órdenes:', error);
        return throwError(() => error);
      })
    );
  }

  /**
   * Obtener orden específica por ID
   */
  getOrderById(orderId: string): Observable<OrderDetails | null> {
    return this.http.get<ApiResponse<OrderDetails>>(`${this.API_URL}/${orderId}`).pipe(
      map((response) => (response.success ? response.data : null)),
      catchError((error) => {
        console.error('Error al obtener orden:', error);
        return of(null);
      })
    );
  }

  /**
   * Obtener estadísticas de órdenes del usuario
   */
  getOrderStats(): Observable<OrderStats> {
    return this.http.get<ApiResponse<OrderStats>>(`${this.API_URL}/stats`).pipe(
      map((response) => (response.success ? response.data : this.getDefaultOrderStats())),
      catchError((error) => {
        console.error('Error al obtener estadísticas de órdenes:', error);
        return of(this.getDefaultOrderStats());
      })
    );
  }

  /**
   * Cancelar orden
   */
  cancelOrder(orderId: string): Observable<boolean> {
    return this.http.post<ApiResponse<any>>(`${this.API_URL}/${orderId}/cancel`, {}).pipe(
      map((response) => response.success),
      catchError((error) => {
        console.error('Error al cancelar orden:', error);
        return of(false);
      })
    );
  }

  /**
   * Obtener texto del estado formateado
   */
  getStatusText(estado: string): string {
    const texts: Record<string, string> = {
      completada: 'Completada',
      pendiente: 'Pendiente',
      cancelada: 'Cancelada',
      reembolsada: 'Reembolsada'
    };

    return texts[estado] || estado;
  }

  /**
   * Verificar si una orden se puede cancelar
   */
  canCancelOrder(order: Order): boolean {
    return order.estado === 'pendiente';
  }

  /**
   * Calcular total de items en una orden
   */
  getTotalItems(order: Order): number {
    //   Sumar las cantidades reales, no contar registros
    const totalEntradas = order.total_entradas || 0;
    const totalProductosBar = order.total_productos_bar || 0;

    return totalEntradas + totalProductosBar;
  }

  /**
   * Formatear fecha para mostrar
   */
  formatDate(dateString: string): string {
    return new Date(dateString).toLocaleDateString('es-ES', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  /**
   * Formatear moneda
   */
  formatCurrency(amount: number): string {
    return new Intl.NumberFormat('es-US', {
      style: 'currency',
      currency: 'USD'
    }).format(amount);
  }

  // ==================== MÉTODOS AUXILIARES ====================

  /**
   * Formatear items del carrito para la API
   */
  private formatCartItemsForAPI(cartItems: CartItem[]): any[] {
    return cartItems.map((item) => {
      const formattedItem: any = {
        tipo: item.tipo,
        cantidad: item.cantidad,
        precio: item.precio
      };

      if (item.tipo === 'pelicula' && item.pelicula && item.funcion) {
        formattedItem.pelicula = {
          id: item.pelicula.id,
          titulo: item.pelicula.titulo,
          poster: item.pelicula.poster
        };
        formattedItem.funcion = {
          id: item.funcion.id,
          fecha: item.funcion.fecha,
          hora: item.funcion.hora,
          sala: item.funcion.sala,
          precio: item.funcion.precio
        };
        if ('asientos_seleccionados' in item) {
          formattedItem.asientos_seleccionados = item.asientos_seleccionados || [];
        }
      }

      if (item.tipo === 'bar' && item.barProduct) {
        formattedItem.producto_id = item.barProduct.id;
        formattedItem.barProduct = {
          id: item.barProduct.id,
          nombre: item.barProduct.nombre,
          categoria: item.barProduct.categoria,
          precio: item.barProduct.precio
        };

        if (item.barOptions) {
          formattedItem.barOptions = {
            tamano: item.barOptions.tamano,
            extras: item.barOptions.extras,
            notas: item.barOptions.notas
          };
        }
      }

      return formattedItem;
    });
  }

  /**
   * Obtener estadísticas por defecto
   */
  private getDefaultOrderStats(): OrderStats {
    return {
      totalOrdenes: 0,
      ordenesCompletadas: 0,
      ordenesPendientes: 0,
      ordenesCanceladas: 0,
      totalIngresos: 0,
      ticketPromedio: 0
    };
  }
}

// ==================== INTERFACES ====================

export interface ApiResponse<T> {
  success: boolean;
  message?: string;
  data: T;
  errors?: string[];
}

export interface CheckoutData {
  user: {
    id: number;
    points: number;
  };
  cart: {
    items: any[];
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

export interface CheckoutResponse {
  success: boolean;
  data: CheckoutData | null;
  message: string;
}

export interface AvailabilityResponse {
  success: boolean;
  available: boolean;
  items: any[];
  errors: string[];
}

export interface PointsApplicationResponse {
  success: boolean;
  puntosAplicados: number;
  descuento: number;
  nuevoTotal: number;
  message: string;
}

export interface PaymentData {
  nombre_cliente: string;
  email_cliente: string;
  telefono_cliente?: string;
  metodo_pago: 'tarjeta' | 'paypal';
  cartItems: any[];

  // Para PayPal
  paypal?: {
    transaction_id: string;
    payer_id: string;
    status: string;
  };
}

export interface PaymentResponse {
  success: boolean;
  orderId: string;
  total: number;
  fecha: string;
  puntos: {
    ganados: number;
    total: number;
  } | null;
  confirmacion: {
    numeroOrden: string;
    email: string;
    nombre: string;
    items: number;
    fecha: string;
  } | null;
  message: string;
}

export interface Order {
  id: string;
  total: number;
  subtotal: number;
  impuestos?: number; //   campo opcional para impuestos
  estado: 'pendiente' | 'completada' | 'cancelada' | 'reembolsada';
  metodo_pago: string;
  fecha_creacion: string;
  total_entradas: number;
  total_productos_bar: number;
}

export interface OrderDetails extends Order {
  impuestos: number;
  cargo_servicio: number;
  email_cliente: string;
  nombre_cliente: string;
  telefono_cliente?: string;
  items_peliculas: OrderItemPelicula[];
  items_bar: OrderItemBar[];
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

export interface OrderItemPelicula {
  id: number;
  funcionId: string;
  peliculaTitulo: string;
  funcionSala: string;
  funcionFecha: string;
  funcionHora: string;
  funcionPrecio: number;
  cantidad: number;
  precioUnitario: number;
  subtotal: number;
  asientosSeleccionados: string[];
  tipoAsiento: 'estandar' | 'vip';
}

export interface OrderItemBar {
  id: number;
  productoId: number;
  productoNombre: string;
  productoCategoria: string;
  productoImagen?: string;
  productoPrecio: number;
  cantidad: number;
  precioUnitario: number;
  subtotal: number;
  tamanoSeleccionado: any;
  extrasSeleccionados: any[];
  notas: string;
}
