import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, computed, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';

import { AuthSession } from '../../../core/auth/auth-session';
import { rejectionReason } from '../../../core/http/api-error';
import { openModal } from '../../../shared/modal';
import { Toaster } from '../../../shared/toast/toaster';
import { PointsApi } from '../../rewards/points-api';
import { CartStore } from '../cart-store';
import { CheckoutApi, CheckoutOptions, Payment, PaymentMethod, PaymentRequest } from '../checkout-api';
import { HoldStore } from '../hold-store';
import { PurchaseQuote } from '../purchase-quote';
import { OrderSummary } from './order-summary/order-summary';
import { PaymentFlow } from './payment-flow';
import { PaypalButton } from './paypal-button/paypal-button';
import { PointsRedeem } from './points-redeem/points-redeem';

@Component({
  selector: 'app-checkout',
  templateUrl: './checkout.html',
  styleUrl: './checkout.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, FormsModule, CurrencyPipe, PointsRedeem, OrderSummary, PaypalButton],
  providers: [PurchaseQuote]
})
export class Checkout implements OnInit {
  private cart = inject(CartStore);
  private holds = inject(HoldStore);
  private api = inject(CheckoutApi);
  private flow = inject(PaymentFlow);
  private pointsApi = inject(PointsApi);
  private router = inject(Router);
  private toaster = inject(Toaster);
  private user = inject(AuthSession).user();
  protected readonly pricing = inject(PurchaseQuote);
  protected readonly quote = this.pricing.quote;

  protected readonly options = signal<CheckoutOptions | null>(null);

  // Formulario
  protected readonly name = signal(this.user?.nombre ?? '');
  protected readonly email = signal(this.user?.email ?? '');
  protected readonly phone = signal('');
  protected readonly chosenMethod = signal<Exclude<PaymentMethod, 'puntos'>>('tarjeta');
  protected readonly card = signal('aprobada');
  protected readonly acceptsTerms = signal(false);

  /** Si los puntos cubren todo, no hace falta otro método */
  protected readonly method = computed<PaymentMethod>(() =>
    this.quote()?.total === 0 ? 'puntos' : this.chosenMethod()
  );

  protected readonly paying = this.holds.paying;
  /** Hay un cobro del que todavía no se sabe el resultado */
  protected readonly checking = signal(false);
  protected readonly problem = signal('');

  protected readonly canPay = computed(
    () =>
      !!this.quote() &&
      !this.pricing.loading() &&
      !this.paying() &&
      !this.checking() &&
      this.name().trim().length > 1 &&
      !!this.email().trim() &&
      this.acceptsTerms()
  );

  constructor() {
    // El tiempo terminó o se soltaron los asientos: se vuelve al carrito en vez de pagar solo lo del bar
    let hadSeats = false;
    effect(() => {
      if (!this.holds.ready() || this.paying() || this.checking()) return;
      const hasSeats = this.holds.hold() !== null;
      if (this.pricing.isEmpty() || (hadSeats && !hasSeats)) this.router.navigate(['/cart']);
      hadSeats = hasSeats;
    });
  }

  ngOnInit(): void {
    if (this.flow.pending) this.checkAgain();
    this.api.options().subscribe({
      next: (options) => this.options.set(options),
      error: (error) => {
        console.error('Error al cargar las formas de pago:', error);
        this.problem.set('No pudimos cargar las formas de pago. Revisa tu conexión y recarga la página.');
      }
    });
  }

  protected showPointsHelp(): void {
    openModal('pointsUsageModal');
  }

  protected pay(): void {
    if (this.canPay() && this.method() !== 'paypal') this.run(() => this.flow.pay(this.request()));
  }

  /** La crea el servidor, con el total que él calcula */
  protected readonly createPaypalOrder = async (): Promise<string> => {
    this.start();
    try {
      return (await this.flow.pay(this.request())).paypalOrdenId!;
    } catch (error) {
      this.stop(error);
      throw error;
    }
  };

  protected capturePaypal(): void {
    this.run(() => this.flow.capture());
  }

  protected async cancelPaypal(message: string): Promise<void> {
    await this.flow.cancel();
    this.stop(new Error(message));
  }

  /** Tras un corte o una recarga, pregunta qué pasó con el último pago */
  protected async checkAgain(): Promise<void> {
    this.checking.set(true);
    const payment = await this.flow.resume();
    if (payment?.estado === 'aprobado') {
      this.complete(payment);
      return;
    }
    this.checking.set(false);
    if (payment) {
      this.problem.set('Todavía estamos confirmando tu pago. No vuelvas a pagar: comprueba otra vez en un momento.');
      return;
    }
    this.problem.set('');
    this.holds.load().subscribe();
  }

  protected get pendingPayment(): boolean {
    return !this.paying() && this.flow.pending;
  }

  private request(): Omit<PaymentRequest, 'clave'> {
    const method = this.method();
    return {
      ...this.pricing.purchase(),
      metodo: method,
      ...(method === 'tarjeta' && { tarjeta: this.card() }),
      totalEsperado: this.quote()!.total,
      cliente: {
        nombre: this.name().trim(),
        email: this.email().trim(),
        ...(this.phone().trim() && { telefono: this.phone().trim() })
      }
    };
  }

  private async run(action: () => Promise<Payment>): Promise<void> {
    this.start();
    try {
      const payment = await action();
      if (payment.estado === 'aprobado') this.complete(payment);
      else {
        this.paying.set(false);
        this.problem.set('Todavía estamos confirmando tu pago. No vuelvas a pagar: comprueba otra vez en un momento.');
      }
    } catch (error) {
      this.stop(error);
    }
  }

  private start(): void {
    this.problem.set('');
    this.paying.set(true);
  }

  /** No se cobró: la reserva sigue hasta su hora, y el precio pudo cambiar */
  private stop(error: unknown): void {
    this.problem.set(
      error instanceof Error && !('status' in error)
        ? error.message
        : rejectionReason(error, 'No se pudo completar el pago. Inténtalo otra vez.')
    );
    const hadSeats = this.holds.hold() !== null;
    this.holds.load().subscribe((hold) => {
      // Sin asientos se vuelve al carrito: el motivo tiene que verse también allí
      if (hadSeats && !hold) this.toaster.showWarning(this.problem(), 8000);
      this.paying.set(false);
      this.pricing.reload();
    });
  }

  private complete(payment: Payment): void {
    this.paying.set(true); // al salir de esta página ya no hay asientos que soltar
    this.flow.finish();
    this.router
      .navigate(['/order', payment.ordenId], {
        state: {
          compra: {
            puntos: payment.puntosGanados,
            correo: this.options()?.comprobantePorCorreo ? this.email().trim() : null
          }
        }
      })
      .then(() => {
        this.holds.forget();
        this.paying.set(false);
        this.cart.clear();
        this.pointsApi.getUserPoints().subscribe();
      });
  }
}
