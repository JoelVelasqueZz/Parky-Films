import { Injectable } from '@angular/core';
import { CartItem } from './cart-store';
import { environment } from '../../../environments/environment';

/** La biblioteca de EmailJS se carga desde `index.html` */
declare const emailjs: {
  init(options: { publicKey: string }): void;
  send(serviceId: string, templateId: string, params: Record<string, unknown>): Promise<unknown>;
};

export interface TicketEmailData {
  orderId: string;
  nombre: string;
  email: string;
  telefono: string;
  metodoPago: string;
  subtotal: string;
  serviceFee: string;
  taxes: string;
  total: string;
}

@Injectable({
  providedIn: 'root'
})
export class TicketEmail {
  // Claves de EmailJS: se definen en src/environments (vacías en el repositorio)
  private readonly SERVICE_ID = environment.emailjs.serviceId;
  private readonly TEMPLATE_ID = environment.emailjs.templateId;

  constructor() {
    if (this.isConfigured()) {
      emailjs.init({ publicKey: environment.emailjs.publicKey });
    }
  }

  /** Confirmación con las entradas y los productos del bar; `false` si no se pudo enviar */
  async sendTicketEmail(orderData: TicketEmailData, cartItems: CartItem[]): Promise<boolean> {
    if (!this.isConfigured()) {
      console.warn('EmailJS sin configurar: no se envía el correo de confirmación.');
      return false;
    }
    try {
      const peliculaItems = cartItems.filter((item) => item.tipo === 'pelicula');
      const barItems = cartItems.filter((item) => item.tipo === 'bar');

      const templateParams = {
        to_email: orderData.email,
        to_name: orderData.nombre,
        order_id: orderData.orderId,
        total_amount: orderData.total,
        purchase_date: new Date().toLocaleDateString('es-ES'),
        payment_method: orderData.metodoPago,

        movies_details:
          peliculaItems.length > 0 ? this.formatMoviesForEmail(peliculaItems) : 'No se compraron entradas',

        bar_details: barItems.length > 0 ? this.formatBarItemsForEmail(barItems) : 'No se compraron productos del bar',

        subtotal: orderData.subtotal,
        service_fee: orderData.serviceFee,
        taxes: orderData.taxes,

        phone: orderData.telefono || 'No proporcionado',

        has_movies: peliculaItems.length > 0,
        has_bar_items: barItems.length > 0,
        total_tickets: peliculaItems.reduce((sum, item) => sum + item.cantidad, 0),
        total_bar_items: barItems.reduce((sum, item) => sum + item.cantidad, 0)
      };

      await emailjs.send(this.SERVICE_ID, this.TEMPLATE_ID, templateParams);

      return true;
    } catch (error) {
      console.error('Error enviando email:', error);
      return false;
    }
  }

  private formatMoviesForEmail(cartItems: CartItem[]): string {
    return cartItems
      .filter((item) => item.tipo === 'pelicula' && item.pelicula && item.funcion)
      .map(
        (item, index) => `
🎬 ENTRADA ${index + 1}:
   • Película: ${item.pelicula!.titulo}
   • Género: ${item.pelicula!.genero}
   • Sala: ${item.funcion!.sala}
   • Fecha: ${item.funcion!.fecha}
   • Hora: ${item.funcion!.hora}
   • Formato: ${item.funcion!.formato}
   • Asientos: ${item.cantidad}
   • Precio: $${item.subtotal.toFixed(2)}
   ${item.precio > item.funcion!.precio ? '👑 ASIENTOS VIP' : '🪑 ASIENTOS ESTÁNDAR'}
`
      )
      .join('\n');
  }

  private formatBarItemsForEmail(cartItems: CartItem[]): string {
    return cartItems
      .filter((item) => item.tipo === 'bar' && item.barProduct)
      .map((item, index) => {
        let details = `
🍿 PRODUCTO ${index + 1}:
   • Producto: ${item.nombre || item.barProduct!.nombre}
   • Categoría: ${item.barProduct!.categoria}
   • Cantidad: ${item.cantidad}
   • Precio unitario: $${item.precio.toFixed(2)}
   • Subtotal: $${item.subtotal.toFixed(2)}`;

        if (item.barOptions) {
          if (item.barOptions.tamano) {
            details += `\n   • Tamaño: ${item.barOptions.tamano.nombre}`;
          }

          if (item.barOptions.extras && item.barOptions.extras.length > 0) {
            const extras = item.barOptions.extras.map((extra) => extra.nombre).join(', ');
            details += `\n   • Extras: ${extras}`;
          }

          if (item.barOptions.notas && item.barOptions.notas.trim()) {
            details += `\n   • Notas: ${item.barOptions.notas}`;
          }
        }

        if (item.barProduct!.esCombo) {
          details += '\n   🎁 COMBO ESPECIAL';
        }

        return details;
      })
      .join('\n');
  }

  isConfigured(): boolean {
    const c = environment.emailjs;
    return typeof emailjs !== 'undefined' && !!(c.publicKey && c.serviceId && c.templateId);
  }
}
