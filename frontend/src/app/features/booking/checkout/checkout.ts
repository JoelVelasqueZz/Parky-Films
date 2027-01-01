import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, computed, effect, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';

import { AuthSession } from '../../../core/auth/auth-session';
import { rejectionReason } from '../../../core/http/api-error';
import { dayOf, today } from '../../../shared/dates';
import { openModal } from '../../../shared/modal';
import { Toaster } from '../../../shared/toast/toaster';
import { Account, AccountApi } from '../../account/account-api';
import { BillingFields, billingForm, billingOf } from '../../account/billing-fields/billing-fields';
import { PICKUP_RULE } from '../../bar/bar-order-api';
import { LegalApi } from '../../legal/legal-api';
import { PointsApi } from '../../rewards/points-api';
import { CartStore } from '../cart-store';
import { CheckoutApi, CheckoutOptions, Payment, PaymentMethod, PaymentRequest } from '../checkout-api';
import { HoldStore } from '../hold-store';
import { TicketStore } from '../ticket-store';
import { PurchaseQuote } from '../purchase-quote';
import { PurchaseSteps } from '../purchase-steps/purchase-steps';
import { OrderSummary } from './order-summary/order-summary';
import { PaymentFlow } from './payment-flow';
import { PaypalButton } from './paypal-button/paypal-button';
import { PaypalDemo, PaypalDemoStep } from './paypal-demo/paypal-demo';
import { PointsRedeem } from './points-redeem/points-redeem';

/** Tiempo mínimo de cada paso de la ventana simulada, para que se alcance a ver */
const DEMO_PAYING = 1800;
const DEMO_APPROVED = 1300;
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

@Component({
  selector: 'app-checkout',
  templateUrl: './checkout.html',
  styleUrl: './checkout.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    FormsModule,
    PurchaseSteps,
    CurrencyPipe,
    PointsRedeem,
    OrderSummary,
    PaypalButton,
    PaypalDemo,
    BillingFields
  ],
  providers: [PurchaseQuote]
})
export class Checkout implements OnInit {
  private cart = inject(CartStore);
  private holds = inject(HoldStore);
  private api = inject(CheckoutApi);
  private flow = inject(PaymentFlow);
  private pointsApi = inject(PointsApi);
  private tickets = inject(TicketStore);
  private accounts = inject(AccountApi);
  private legal = inject(LegalApi);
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
  // Solo para compras sin función: con ella, el bar se retira ese día
  protected readonly today = today();
  protected readonly lastPickupDay = dayOf(new Date(Date.now() + 7 * 24 * 60 * 60 * 1000));
  protected readonly pickupDay = signal(this.today);
  protected readonly pickupRule = PICKUP_RULE;

  /** Lo guardado en el perfil. Sin ello se puede comprar igual: el servidor revisa todo */
  private readonly account = signal<Account | null>(null);
  protected readonly cards = computed(() => {
    const now = new Date();
    const month = now.getFullYear() * 12 + now.getMonth() + 1;
    return (this.account()?.tarjetas ?? []).filter((card) => card.anio * 12 + card.mes >= month);
  });
  protected readonly savedCard = signal<number | null>(null);
  /** Las cuentas anteriores y las de Google aceptan los términos al comprar */
  protected readonly needsTerms = computed(() => this.account()?.terminosAceptados === false);
  protected readonly adult = signal(false);

  private readonly ownData = signal(false);
  /** Con datos propios: porque se eligió, o porque el total ya no admite «Consumidor final» */
  protected readonly billed = computed(() => this.ownData() || !!this.quote()?.pideFacturacion);
  protected readonly billing = billingForm();
  private readonly billingStatus = toSignal(this.billing.statusChanges, { initialValue: this.billing.status });

  /** Si los puntos cubren todo, no hace falta otro método */
  protected readonly method = computed<PaymentMethod>(() =>
    this.quote()?.total === 0 ? 'puntos' : this.chosenMethod()
  );

  protected readonly paying = this.holds.paying;
  /** Hay un cobro del que todavía no se sabe el resultado */
  protected readonly checking = signal(false);
  protected readonly problem = signal('');
  /** Paso de la ventana de PayPal simulado. `null` si está cerrada */
  protected readonly demo = signal<PaypalDemoStep | null>(null);

  protected readonly canPay = computed(
    () =>
      !!this.quote() &&
      !this.pricing.loading() &&
      !this.paying() &&
      !this.checking() &&
      this.name().trim().length > 1 &&
      !!this.email().trim() &&
      this.validPickupDay() &&
      (!this.billed() || this.billingStatus() === 'VALID') &&
      (!this.needsTerms() || this.adult()) &&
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
    this.loadAccount();
    this.api.options().subscribe({
      next: (options) => this.options.set(options),
      error: (error) => {
        console.error('Error al cargar las formas de pago:', error);
        this.problem.set('No pudimos cargar las formas de pago. Revisa tu conexión y recarga la página.');
      }
    });
  }

  protected chooseBilling(ownData: boolean): void {
    this.ownData.set(ownData);
  }

  private loadAccount(): void {
    this.accounts.get().subscribe({
      next: (account) => {
        const first = !this.account();
        this.account.set(account);
        if (!first) return;
        if (account.facturacion) {
          this.billing.patchValue({ ...account.facturacion, direccion: account.facturacion.direccion ?? '' });
          this.ownData.set(true);
        }
        if (!this.phone() && account.telefono) this.phone.set(account.telefono);
      },
      error: (error) => console.error('Error al cargar tus datos guardados:', error)
    });
  }

  /** Guarda la aceptación antes de cobrar, con la versión del texto vigente */
  private async acceptTerms(): Promise<void> {
    const { version } = await firstValueFrom(this.legal.get());
    await firstValueFrom(this.accounts.acceptTerms(version));
    this.account.update((account) => account && { ...account, terminosAceptados: true });
  }

  /** Si no falta aceptar nada, el pago sale en el mismo momento del clic */
  private charge(): Promise<Payment> {
    const pay = () => this.flow.pay(this.request());
    return this.needsTerms() ? this.acceptTerms().then(pay) : pay();
  }

  protected showPointsHelp(): void {
    openModal('pointsUsageModal');
  }

  protected pay(): void {
    if (!this.canPay() || this.method() === 'paypal') return;
    if (this.method() === 'paypal_demo') {
      this.problem.set('');
      this.demo.set('review');
    } else this.run(() => this.charge());
  }

  /** Se cobra al confirmar en la ventana, no al abrirla */
  protected async payDemo(): Promise<void> {
    if (!this.canPay()) return;
    this.demo.set('paying');
    const approved = await this.run(async () => {
      const [payment] = await Promise.all([this.charge(), wait(DEMO_PAYING)]);
      if (payment.estado === 'aprobado') {
        this.demo.set('approved');
        await wait(DEMO_APPROVED);
      }
      return payment;
    });
    // Si se aprobó, la ventana se va con la página
    if (!approved) this.demo.set(null);
  }

  /** La crea el servidor, con el total que él calcula */
  protected readonly createPaypalOrder = async (): Promise<string> => {
    this.start();
    try {
      return (await this.charge()).paypalOrdenId!;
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

  /** El precio puede cambiar con el día */
  protected choosePickup(day: string): void {
    this.pickupDay.set(day);
    if (this.validPickupDay()) this.pricing.pickup.set(day === this.today ? '' : day);
  }

  private choosesPickupDay(): boolean {
    const quote = this.quote();
    return !!quote && quote.productos.length > 0 && !quote.funcion;
  }

  private validPickupDay(): boolean {
    const day = this.pickupDay();
    return !this.choosesPickupDay() || (day >= this.today && day <= this.lastPickupDay);
  }

  private request(): Omit<PaymentRequest, 'clave'> {
    const method = this.method();
    return {
      ...this.pricing.purchase(),
      metodo: method,
      ...(method === 'tarjeta' && (this.savedCard() ? { tarjetaId: this.savedCard()! } : { tarjeta: this.card() })),
      ...(this.billed() && { facturacion: billingOf(this.billing) }),
      totalEsperado: this.quote()!.total,
      cliente: {
        nombre: this.name().trim(),
        email: this.email().trim(),
        ...(this.phone().trim() && { telefono: this.phone().trim() })
      }
    };
  }

  /** Devuelve si el pago se aprobó */
  private async run(action: () => Promise<Payment>): Promise<boolean> {
    this.start();
    try {
      const payment = await action();
      if (payment.estado === 'aprobado') {
        this.complete(payment);
        return true;
      }
      this.paying.set(false);
      this.problem.set('Todavía estamos confirmando tu pago. No vuelvas a pagar: comprueba otra vez en un momento.');
    } catch (error) {
      this.stop(error);
    }
    return false;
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
    // Faltaba aceptar la versión vigente: se vuelve a preguntar qué falta
    if ((error as { error?: { code?: string } }).error?.code === 'TERMS_REQUIRED') this.loadAccount();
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
        this.tickets.load().subscribe();
      });
  }
}
