import { Injectable } from '@angular/core';

import { PaypalOrder, paypalWindowHtml } from './paypal-window';

export interface PaypalPayment {
  transactionId: string;
  payerId: string;
  status: string;
}

/** Resultado que la ventana deja en sí misma antes de cerrarse */
interface WindowResult {
  success: boolean;
  error?: string;
}

type PaypalWindow = Window & { paymentResult?: WindowResult };

const TIMEOUT = 5 * 60 * 1000;

const randomCode = (length: number) =>
  Math.random()
    .toString(36)
    .slice(2, 2 + length)
    .toUpperCase();

@Injectable({ providedIn: 'root' })
export class PaypalSimulator {
  /** Abre la ventana y espera; si el pago no se completa, falla con el motivo */
  async pay(order: PaypalOrder): Promise<PaypalPayment> {
    if (!this.isAvailable()) {
      throw new Error('Tu navegador está bloqueando ventanas emergentes. Por favor permite popups para PayPal.');
    }

    const result = await this.waitForResult(this.openWindow(order));
    if (!result.success) throw new Error(result.error || 'Pago cancelado por el usuario');

    return {
      transactionId: `PAY-${Date.now().toString().slice(-8)}-${randomCode(6)}`,
      payerId: randomCode(11),
      status: 'COMPLETED'
    };
  }

  /** Se prueba abriendo una ventana mínima */
  isAvailable(): boolean {
    try {
      const popup = window.open('', '', 'width=1,height=1');
      popup?.close();
      return !!popup;
    } catch {
      return false;
    }
  }

  readonly popupHelp = `
      Para usar PayPal necesitas:
      1. Permitir ventanas emergentes en tu navegador
      2. Asegurarte de que JavaScript esté habilitado
      3. No tener bloqueadores de anuncios muy restrictivos
    `;

  private openWindow(order: PaypalOrder): PaypalWindow {
    const features = [
      'width=500',
      'height=700',
      'scrollbars=yes',
      'resizable=yes',
      'status=no',
      'location=no',
      'toolbar=no',
      'menubar=no',
      `left=${screen.width / 2 - 250}`,
      `top=${screen.height / 2 - 350}`
    ].join(',');
    const popup: PaypalWindow | null = window.open('about:blank', 'PayPalPayment', features);
    if (!popup) {
      throw new Error('No se pudo abrir la ventana de PayPal. Verifica que los popups estén habilitados.');
    }

    try {
      popup.document.write(paypalWindowHtml(order));
      popup.document.close();
      popup.focus();
    } catch {
      popup.close();
      throw new Error('Error al cargar el contenido de PayPal');
    }
    return popup;
  }

  /** La ventana no puede avisar: se consulta cada segundo */
  private waitForResult(popup: PaypalWindow): Promise<WindowResult> {
    return new Promise((resolve, reject) => {
      const finish = () => {
        clearInterval(check);
        clearTimeout(timeout);
      };
      const check = setInterval(() => {
        let result: WindowResult | undefined;
        try {
          result = popup.paymentResult;
          if (!result && popup.closed) result = { success: false, error: 'Ventana cerrada inesperadamente' };
        } catch {
          result = { success: false, error: 'Error de comunicación con PayPal' };
        }
        if (result) {
          finish();
          resolve(result);
        }
      }, 1000);
      const timeout = setTimeout(() => {
        finish();
        if (!popup.closed) popup.close();
        reject(new Error('Timeout de PayPal (5 minutos)'));
      }, TIMEOUT);
    });
  }
}
