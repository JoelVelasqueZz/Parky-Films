// email.service.ts - Versión CDN actualizada
import { Injectable } from '@angular/core';
import { CartItem } from './cart-store';
import { environment } from '../../../environments/environment';

//  Declarar emailjs como variable global
declare var emailjs: any;

@Injectable({
  providedIn: 'root'
})
export class EmailService {
  // Claves de EmailJS: se definen en src/environments (vacías en el repositorio)
  private readonly SERVICE_ID = environment.emailjs.serviceId;
  private readonly TEMPLATE_ID = environment.emailjs.templateId;

  constructor() {
    if (this.isConfigured()) {
      emailjs.init({ publicKey: environment.emailjs.publicKey });
    }
  }

  //  ENVIAR EMAIL CON ENTRADAS Y PRODUCTOS DEL BAR
  async sendTicketEmail(orderData: any, cartItems: CartItem[]): Promise<boolean> {
    if (!this.isConfigured()) {
      console.warn('EmailJS sin configurar: no se envía el correo de confirmación.');
      return false;
    }
    try {
      // Verificar que emailjs esté disponible
      if (typeof emailjs === 'undefined') {
        throw new Error('EmailJS no está cargado desde el CDN');
      }

      // Separar items por tipo
      const peliculaItems = cartItems.filter(item => item.tipo === 'pelicula');
      const barItems = cartItems.filter(item => item.tipo === 'bar');
      
      // Preparar datos para el template
      const templateParams = {
        to_email: orderData.email,
        to_name: orderData.nombre,
        order_id: orderData.orderId,
        total_amount: orderData.total,
        purchase_date: new Date().toLocaleDateString('es-ES'),
        payment_method: orderData.metodoPago,
        
        // Información detallada de las películas
        movies_details: peliculaItems.length > 0 ? this.formatMoviesForEmail(peliculaItems) : 'No se compraron entradas',
        
        // Información detallada de productos del bar
        bar_details: barItems.length > 0 ? this.formatBarItemsForEmail(barItems) : 'No se compraron productos del bar',
        
        // Desglose de precios
        subtotal: orderData.subtotal,
        service_fee: orderData.serviceFee,
        taxes: orderData.taxes,
        
        // Info adicional
        phone: orderData.telefono || 'No proporcionado',
        
        // Resumen de compra
        has_movies: peliculaItems.length > 0,
        has_bar_items: barItems.length > 0,
        total_tickets: peliculaItems.reduce((sum, item) => sum + item.cantidad, 0),
        total_bar_items: barItems.reduce((sum, item) => sum + item.cantidad, 0)
      };

      await emailjs.send(
        this.SERVICE_ID,
        this.TEMPLATE_ID,
        templateParams
      );

      return true;

    } catch (error) {
      console.error('Error enviando email:', error);
      return false;
    }
  }

  //  FORMATEAR INFORMACIÓN DE PELÍCULAS PARA EMAIL
  private formatMoviesForEmail(cartItems: CartItem[]): string {
    return cartItems
      .filter(item => item.tipo === 'pelicula' && item.pelicula && item.funcion)
      .map((item, index) => `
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
`).join('\n');
  }

  //   FORMATEAR INFORMACIÓN DE PRODUCTOS DEL BAR PARA EMAIL
  private formatBarItemsForEmail(cartItems: CartItem[]): string {
    return cartItems
      .filter(item => item.tipo === 'bar' && item.barProduct)
      .map((item, index) => {
        let details = `
🍿 PRODUCTO ${index + 1}:
   • Producto: ${item.nombre || item.barProduct!.nombre}
   • Categoría: ${item.barProduct!.categoria}
   • Cantidad: ${item.cantidad}
   • Precio unitario: $${item.precio.toFixed(2)}
   • Subtotal: $${item.subtotal.toFixed(2)}`;

        // Agregar información de opciones si las hay
        if (item.barOptions) {
          if (item.barOptions.tamano) {
            details += `\n   • Tamaño: ${item.barOptions.tamano.nombre}`;
          }
          
          if (item.barOptions.extras && item.barOptions.extras.length > 0) {
            const extras = item.barOptions.extras.map(extra => extra.nombre).join(', ');
            details += `\n   • Extras: ${extras}`;
          }
          
          if (item.barOptions.notas && item.barOptions.notas.trim()) {
            details += `\n   • Notas: ${item.barOptions.notas}`;
          }
        }

        if (item.barProduct!.es_combo) {
          details += '\n   🎁 COMBO ESPECIAL';
        }

        return details;
      }).join('\n');
  }

  //  VALIDAR CONFIGURACIÓN
  isConfigured(): boolean {
    const c = environment.emailjs;
    return typeof emailjs !== 'undefined' && !!(c.publicKey && c.serviceId && c.templateId);
  }
}