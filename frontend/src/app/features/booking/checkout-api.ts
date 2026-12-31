import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

import { environment } from '../../../environments/environment';
import { ApiResponse } from '../../core/http/api-response';
import { Billing } from '../account/account-api';
import { ProductExtra, ProductSize } from '../bar/bar-api';
import { Saving } from '../promotions/promotion-api';
import { HeldSeat, HeldShowtime } from './hold-store';

export interface CheckoutOptions {
  modoDemo: boolean;
  tarjetas: { id: string; nombre: string; descripcion: string }[];
  /** El PayPal oficial. `clientId` es null si no está activado; el simulado siempre está */
  paypal: { clientId: string | null };
  /** El servidor manda comprobantes por correo */
  comprobantePorCorreo: boolean;
}

/** Qué se compra. Nunca lleva precios */
export interface Purchase {
  reservaId: string | null;
  productos: {
    productoId: number;
    cantidad: number;
    tamanoId: number | null;
    extrasIds: number[];
    notas: string;
  }[];
  puntos: number;
  /** El día en que se retira un pedido solo del bar; sin él, es hoy */
  retiro?: string;
}

export interface QuotedProduct {
  productoId: number;
  nombre: string;
  categoria: string;
  imagen: string | null;
  esCombo: boolean;
  cantidad: number;
  tamano: ProductSize | null;
  extras: ProductExtra[];
  notas: string | null;
  precioUnitario: number;
  /** Sin promociones */
  subtotalNormal: number;
  subtotal: number;
}

export interface Quote {
  funcion: HeldShowtime | null;
  /** `precioNormal`: con su tarifa, sin promociones */
  entradas: (HeldSeat & { tipoNombre: string; precioNormal: number })[];
  productos: QuotedProduct[];
  /** Ya están descontadas de los precios */
  promociones: Saving[];
  subtotal: number;
  cargoServicio: number;
  impuestos: number;
  totalSinDescuento: number;
  puntos: { disponibles: number; maximo: number; usados: number; descuento: number; porGanar: number };
  total: number;
  /** Sobre $50 la factura necesita datos; «Consumidor final» no vale */
  pideFacturacion: boolean;
}

export type PaymentMethod = 'tarjeta' | 'paypal_demo' | 'paypal' | 'puntos';

export interface PaymentRequest extends Purchase {
  /** La misma clave nunca cobra dos veces */
  clave: string;
  metodo: PaymentMethod;
  tarjeta?: string;
  /** Una tarjeta guardada en el perfil, en vez de elegir cómo responde el banco */
  tarjetaId?: number;
  /** Sin datos, la compra va a «Consumidor final» */
  facturacion?: Billing;
  /** El total que se mostró: si cambió, el servidor avisa en vez de cobrar */
  totalEsperado: number;
  cliente: { nombre: string; email: string; telefono?: string };
}

export interface Payment {
  clave: string;
  estado: 'esperando' | 'en_proceso' | 'aprobado' | 'rechazado' | 'sin_respuesta' | 'cancelado';
  metodo: PaymentMethod;
  total: number;
  motivo: string | null;
  ordenId: string | null;
  paypalOrdenId: string | null;
  puntosUsados: number;
  puntosGanados: number;
}

@Injectable({ providedIn: 'root' })
export class CheckoutApi {
  private http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/checkout`;

  options(): Observable<CheckoutOptions> {
    return this.http.get<ApiResponse<CheckoutOptions>>(`${this.url}/options`).pipe(map(({ data }) => data));
  }

  quote(purchase: Purchase): Observable<Quote> {
    return this.post<Quote>('quote', purchase);
  }

  pay(request: PaymentRequest): Observable<Payment> {
    return this.post<Payment>('payments', request);
  }

  /** Qué pasó con un intento, también después de un corte */
  status(clave: string): Observable<Payment> {
    return this.http.get<ApiResponse<Payment>>(`${this.url}/payments/${clave}`).pipe(map(({ data }) => data));
  }

  capture(clave: string): Observable<Payment> {
    return this.post<Payment>(`payments/${clave}/capture`, {});
  }

  cancel(clave: string): Observable<Payment> {
    return this.post<Payment>(`payments/${clave}/cancel`, {});
  }

  private post<T>(path: string, body: unknown): Observable<T> {
    return this.http.post<ApiResponse<T>>(`${this.url}/${path}`, body).pipe(map(({ data }) => data));
  }
}
