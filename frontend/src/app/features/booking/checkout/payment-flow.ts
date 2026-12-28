import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { apiError } from '../../../core/http/api-error';
import { CheckoutApi, Payment, PaymentRequest } from '../checkout-api';

const STORAGE_KEY = 'parky.pago';
const CHECKS = 10;
const WAIT = 3000;

/**
 * Un intento de pago de principio a fin. Su clave se guarda en la pestaña: si la conexión se corta o la
 * página se recarga, se pregunta al servidor qué pasó en vez de cobrar otra vez.
 * Devuelve el pago aprobado o todavía en proceso; si no se cobró, el error llega con su motivo
 */
@Injectable({ providedIn: 'root' })
export class PaymentFlow {
  private api = inject(CheckoutApi);
  /** El último intento del que no se supo nada: repetir la misma compra usa la misma clave */
  private unanswered: { clave: string; content: string } | null = null;

  get pending(): boolean {
    return sessionStorage.getItem(STORAGE_KEY) !== null;
  }

  async pay(request: Omit<PaymentRequest, 'clave'>): Promise<Payment> {
    const content = JSON.stringify(request);
    const clave = this.unanswered?.content === content ? this.unanswered.clave : crypto.randomUUID();
    sessionStorage.setItem(STORAGE_KEY, clave);
    this.unanswered = { clave, content };
    return this.follow(clave, () => firstValueFrom(this.api.pay({ ...request, clave })));
  }

  /** Cobra lo que la persona aprobó en PayPal */
  async capture(): Promise<Payment> {
    const clave = this.key();
    return this.follow(clave, () => firstValueFrom(this.api.capture(clave)));
  }

  /** La persona cerró PayPal sin pagar */
  async cancel(): Promise<void> {
    if (!this.pending) return;
    await firstValueFrom(this.api.cancel(this.key())).catch((error) =>
      console.error('Error al cancelar el pago:', error)
    );
    this.finish();
  }

  /** Qué pasó con el intento que quedó pendiente. `null` si no se llegó a cobrar nada */
  async resume(): Promise<Payment | null> {
    if (!this.pending) return null;
    const payment = await this.check(this.key());
    if (payment?.estado === 'esperando') await this.cancel();
    return payment && ['aprobado', 'en_proceso'].includes(payment.estado) ? payment : null;
  }

  finish(): void {
    sessionStorage.removeItem(STORAGE_KEY);
    this.unanswered = null;
  }

  private key(): string {
    return sessionStorage.getItem(STORAGE_KEY) ?? '';
  }

  private async follow(clave: string, send: () => Promise<Payment>): Promise<Payment> {
    let payment: Payment | null;
    try {
      payment = await send();
    } catch (error) {
      if (!isUnknown(error)) {
        this.finish();
        throw error;
      }
      payment = null;
    }
    if (!payment || payment.estado === 'en_proceso') payment = await this.check(clave);

    if (!payment) {
      sessionStorage.removeItem(STORAGE_KEY);
      throw new Error('No pudimos conectar con el servidor y no se hizo ningún cobro. Inténtalo otra vez.');
    }
    if (['rechazado', 'sin_respuesta', 'cancelado'].includes(payment.estado)) {
      this.finish();
      throw new Error(payment.motivo ?? 'El pago no se completó y no se hizo ningún cobro.');
    }
    return payment;
  }

  /** Pregunta por el pago hasta tener una respuesta. `null` si el servidor no lo recibió */
  private async check(clave: string): Promise<Payment | null> {
    let payment: Payment | null = null;
    let missing = 0;
    for (let i = 0; i < CHECKS; i++) {
      try {
        payment = await firstValueFrom(this.api.status(clave));
        if (payment.estado !== 'en_proceso') {
          if (payment.estado !== 'aprobado' && payment.estado !== 'esperando') this.finish();
          return payment;
        }
      } catch (error) {
        // Se confirma una vez más: la petición podía seguir en camino
        if ((error as HttpErrorResponse).status === 404 && ++missing === 2) {
          sessionStorage.removeItem(STORAGE_KEY);
          return null;
        }
      }
      if (i < CHECKS - 1) await new Promise((resolve) => setTimeout(resolve, WAIT));
    }
    // Sin conexión todavía: se conserva la clave para volver a preguntar
    return payment ?? ({ clave, estado: 'en_proceso' } as Payment);
  }
}

/** La conexión se cortó o el servidor falló a mitad: no se sabe si hubo cobro */
const isUnknown = (error: unknown): boolean => {
  const { status } = error as HttpErrorResponse;
  return status === 0 || (status >= 500 && apiError(error).code !== 'PAYMENT_NO_RESPONSE');
};
