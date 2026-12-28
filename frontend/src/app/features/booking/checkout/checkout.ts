import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';

import { AuthSession } from '../../../core/auth/auth-session';
import { errorMessage } from '../../../core/http/api-error';
import { openModal } from '../../../shared/modal';
import { Toaster } from '../../../shared/toast/toaster';
import { HistoryApi } from '../../account/history-api';
import { PointsApi } from '../../rewards/points-api';
import { CartStore } from '../cart-store';
import { CheckoutData, OrderApi, PaymentData, PaymentResult, PointsDiscount } from '../order-api';
import { PaypalPayment, PaypalSimulator } from '../paypal-simulator';
import { Pricing, Totals } from '../pricing';
import { TicketEmail } from '../ticket-email';
import { CardForm } from './card-form/card-form';
import { Card, EMPTY_CARD, checkCard } from './card-validation';
import { OrderSummary } from './order-summary/order-summary';
import { PointsRedeem } from './points-redeem/points-redeem';

@Component({
  selector: 'app-checkout',
  templateUrl: './checkout.html',
  styleUrl: './checkout.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, FormsModule, CurrencyPipe, CardForm, PointsRedeem, OrderSummary]
})
export class Checkout implements OnInit {
  private cart = inject(CartStore);
  private orderApi = inject(OrderApi);
  private pointsApi = inject(PointsApi);
  private historyApi = inject(HistoryApi);
  private router = inject(Router);
  private toaster = inject(Toaster);
  private ticketEmail = inject(TicketEmail);
  private paypal = inject(PaypalSimulator);
  private pricing = inject(Pricing);
  protected readonly auth = inject(AuthSession);

  /** El carrito al entrar: el resumen sigue a la vista después de vaciarlo */
  protected readonly items = this.cart.items();

  // Formulario
  protected readonly name = signal('');
  protected readonly email = signal('');
  protected readonly phone = signal('');
  protected readonly method = signal<PaymentData['metodoPago']>('tarjeta');
  protected readonly acceptsTerms = signal(false);
  protected readonly card = signal<Card>(EMPTY_CARD);
  protected readonly cardCheck = computed(() => checkCard(this.card()));

  protected readonly canPay = computed(
    () =>
      !!this.name().trim() &&
      !!this.email().trim() &&
      this.acceptsTerms() &&
      (this.method() === 'paypal' || this.cardCheck().valid)
  );

  // Importes y puntos
  protected readonly loading = signal(true);
  protected readonly paying = signal(false);
  protected readonly totals = signal<Totals>({ subtotal: 0, serviceFee: 0, taxes: 0, total: 0 });
  protected readonly availablePoints = signal(0);
  protected readonly pointsToEarn = signal(0);
  protected readonly pointsToUse = signal<number | null>(0);
  protected readonly applyingPoints = signal(false);
  protected readonly discount = signal<PointsDiscount | null>(null);

  protected readonly total = computed(() => this.discount()?.nuevoTotal ?? this.totals().total);
  /** El menor entre los puntos disponibles y lo que vale la compra ($1 = 100 puntos) */
  protected readonly maxPoints = computed(() => Math.min(this.availablePoints(), Math.floor(this.total() * 100)));

  ngOnInit(): void {
    if (this.items.length === 0) {
      this.router.navigate(['/cart']);
      return;
    }

    if (this.auth.user()) {
      this.pointsApi.getUserPoints().subscribe((points) => this.availablePoints.set(points.puntosActuales));
    }

    this.orderApi.initializeCheckout(this.items).subscribe({
      next: (data) => this.useServerTotals(data),
      error: (error) => {
        console.error('Error al inicializar checkout:', error);
        this.toaster.showError(errorMessage(error, 'Error de conexión'));
        this.useLocalTotals();
      }
    });
  }

  protected setPoints(points: number | null): void {
    const max = this.maxPoints();
    if (points !== null && points > max) {
      this.toaster.showWarning(`Máximo ${max} puntos para esta compra`);
      this.pointsToUse.set(max);
      return;
    }
    this.pointsToUse.set(points !== null && points < 0 ? 0 : points);
  }

  protected applyPoints(): void {
    const points = this.pointsToUse() ?? 0;
    this.applyingPoints.set(true);
    this.orderApi.applyPoints(points, this.total()).subscribe({
      next: (discount) => {
        this.discount.set(discount);
        this.applyingPoints.set(false);
        this.toaster.showSuccess(`¡${points} puntos aplicados! Descuento: $${discount.descuento.toFixed(2)}`);
      },
      error: (error) => {
        console.error('Error al aplicar puntos:', error);
        this.applyingPoints.set(false);
        this.toaster.showError(errorMessage(error, 'Error al aplicar puntos'));
      }
    });
  }

  protected removePoints(): void {
    this.discount.set(null);
    this.pointsToUse.set(0);
    this.toaster.showInfo('Puntos removidos del checkout');
  }

  protected showPointsHelp(): void {
    openModal('pointsUsageModal');
  }

  /** Se comprueban las existencias justo antes de cobrar */
  protected pay(): void {
    if (!this.canPay()) {
      this.toaster.showWarning('Por favor completa todos los campos requeridos');
      return;
    }

    this.paying.set(true);
    this.orderApi.validateAvailability(this.items).subscribe(({ available, errors }) => {
      if (!available) {
        this.paying.set(false);
        this.toaster.showError(errors.join('. ') || 'Algunos items ya no están disponibles');
      } else if (this.method() === 'paypal') {
        this.payWithPaypal();
      } else {
        this.toaster.showInfo('Procesando pago con tarjeta...');
        setTimeout(() => this.completePayment(), 2000);
      }
    });
  }

  private useServerTotals({ totals, points }: CheckoutData): void {
    this.totals.set(totals);
    this.availablePoints.set(points.available);
    this.pointsToEarn.set(points.toEarn);
    this.loading.set(false);
  }

  /** Sin respuesta del servidor se calcula aquí con las tarifas conocidas */
  private useLocalTotals(): void {
    const totals = this.pricing.totals(this.cart.total());
    this.totals.set(totals);
    this.pointsToEarn.set(Math.floor(totals.total * this.pricing.rates().puntosPorDolar));
    this.loading.set(false);
  }

  private async payWithPaypal(): Promise<void> {
    if (!this.paypal.isAvailable()) {
      this.paying.set(false);
      this.toaster.showError('PayPal no está disponible. ' + this.paypal.popupHelp);
      return;
    }

    this.toaster.showInfo('Abriendo PayPal...');
    try {
      const payment = await this.paypal.pay({
        orderId: `TMP-${Date.now()}`,
        total: this.total().toFixed(2),
        email: this.email(),
        items: this.items
      });
      this.toaster.showSuccess('Pago con PayPal exitoso!');
      this.completePayment(payment);
    } catch (error) {
      const reason = (error as Error).message;
      this.paying.set(false);
      this.toaster.showError(
        reason.includes('popup') ? `${reason} Verifica la configuración de tu navegador.` : reason
      );
    }
  }

  /** Los datos de la tarjeta se quedan en el navegador */
  private completePayment(paypal?: PaypalPayment): void {
    this.orderApi
      .processPayment({
        nombreCliente: this.name(),
        emailCliente: this.email(),
        telefonoCliente: this.phone().trim() || undefined, // vacío no pasa la validación del servidor
        metodoPago: this.method(),
        cartItems: this.items.map((item) =>
          item.tipo === 'pelicula'
            ? {
                ...item,
                asientosSeleccionados: (item.asientosSeleccionados ?? []).filter((seat) => /^[A-Z]\d+$/.test(seat))
              }
            : item
        ),
        ...(paypal && { paypal })
      })
      .subscribe({
        next: (order) => this.onPaid(order, paypal),
        error: (error) => {
          console.error('Error al procesar pago:', error);
          this.paying.set(false);
          this.toaster.showError(errorMessage(error, 'Error al procesar pago'));
        }
      });
  }

  private onPaid(order: PaymentResult, paypal?: PaypalPayment): void {
    this.paying.set(false);
    this.cart.clearCart();

    if (this.auth.user()) {
      for (const { tipo, pelicula } of this.items) {
        if (tipo !== 'pelicula' || !pelicula) continue;
        this.historyApi.recordPurchase(pelicula.id!).subscribe({
          error: (error) => console.error(`Error guardando historial para ${pelicula.titulo}:`, error)
        });
      }
    }

    const method = paypal ? 'PayPal' : 'Tarjeta de Crédito';
    this.toaster.showSuccess(`¡Pago exitoso con ${method}! Orden: ${order.orderId}`, 6000);

    const earned = order.puntos?.ganados ?? 0;
    if (earned > 0) setTimeout(() => this.toaster.showInfo(`¡Has ganado ${earned} puntos!`, 5000), 2000);
    if (paypal) setTimeout(() => this.toaster.showInfo(`PayPal ID: ${paypal.transactionId}`, 4000), 4000);

    this.sendConfirmation(order, method);
    setTimeout(() => this.router.navigate(['/home']), 7000);
  }

  private async sendConfirmation(order: PaymentResult, metodoPago: string): Promise<void> {
    // Sin claves de EmailJS no se envía ni se anuncia ningún correo
    if (!this.ticketEmail.isConfigured()) return;

    this.toaster.showInfo('Enviando confirmación por email...');
    const { subtotal, serviceFee, taxes } = this.totals();
    const sent = await this.ticketEmail.sendTicketEmail(
      {
        orderId: order.orderId,
        nombre: this.name(),
        email: this.email(),
        telefono: this.phone(),
        metodoPago,
        subtotal: subtotal.toFixed(2),
        serviceFee: serviceFee.toFixed(2),
        taxes: taxes.toFixed(2),
        total: order.total.toFixed(2)
      },
      this.items
    );

    if (sent) this.toaster.showSuccess(`Confirmación enviada a ${this.email()}`);
    else this.toaster.showWarning(`Error enviando email. Tu compra fue exitosa. Orden: ${order.orderId}`);
  }
}
