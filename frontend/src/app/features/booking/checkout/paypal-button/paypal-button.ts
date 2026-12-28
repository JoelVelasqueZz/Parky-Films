import {
  CUSTOM_ELEMENTS_SCHEMA,
  ChangeDetectionStrategy,
  Component,
  OnInit,
  input,
  output,
  signal
} from '@angular/core';

const SDK = 'https://www.sandbox.paypal.com/web-sdk/v6/core';

interface PaymentSession {
  start(options: { presentationMode: 'auto' }, order: Promise<{ orderId: string }>): Promise<void>;
}

interface PaypalSdk {
  createInstance(options: { clientId: string; components: string[] }): Promise<{
    createPayPalOneTimePaymentSession(callbacks: {
      onApprove: () => void | Promise<void>;
      onCancel: () => void;
      onError: (error: unknown) => void;
    }): PaymentSession;
  }>;
}

/** Se carga una sola vez y solo cuando alguien elige PayPal. Siempre es el entorno de pruebas */
let loading: Promise<PaypalSdk> | undefined;
function loadSdk(): Promise<PaypalSdk> {
  loading ??= new Promise<PaypalSdk>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = SDK;
    script.onload = () => resolve((window as unknown as { paypal: PaypalSdk }).paypal);
    script.onerror = () => {
      loading = undefined;
      script.remove();
      reject(new Error('No se pudo cargar PayPal'));
    };
    document.head.append(script);
  });
  return loading;
}

/** El botón oficial de PayPal. La orden la crea el servidor, con su propio monto */
@Component({
  selector: 'app-paypal-button',
  templateUrl: './paypal-button.html',
  styleUrl: './paypal-button.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  schemas: [CUSTOM_ELEMENTS_SCHEMA]
})
export class PaypalButton implements OnInit {
  readonly clientId = input.required<string>();
  readonly disabled = input(false);
  /** Empieza el pago y devuelve la orden de PayPal. Si falla, avisa quien la crea */
  readonly createOrder = input.required<() => Promise<string>>();

  readonly approved = output<void>();
  readonly cancelled = output<void>();
  readonly failed = output<void>();

  protected readonly state = signal<'loading' | 'ready' | 'error'>('loading');
  private session?: PaymentSession;

  ngOnInit(): void {
    this.load();
  }

  protected async load(): Promise<void> {
    this.state.set('loading');
    try {
      const sdk = await loadSdk();
      const instance = await sdk.createInstance({ clientId: this.clientId(), components: ['paypal-payments'] });
      this.session = instance.createPayPalOneTimePaymentSession({
        onApprove: () => this.approved.emit(),
        onCancel: () => this.cancelled.emit(),
        onError: (error) => this.fail(error)
      });
      this.state.set('ready');
    } catch (error) {
      console.error('Error al preparar PayPal:', error);
      this.state.set('error');
    }
  }

  /** PayPal se abre en el mismo clic, antes de tener la orden: así el navegador no bloquea la ventana */
  protected async open(): Promise<void> {
    if (this.disabled() || !this.session) return;
    let created = true;
    const order = this.createOrder()().then(
      (orderId) => ({ orderId }),
      (error) => {
        created = false;
        throw error;
      }
    );
    try {
      await this.session.start({ presentationMode: 'auto' }, order);
    } catch (error) {
      if (created) this.fail(error);
    }
  }

  private fail(error: unknown): void {
    console.error('Error de PayPal:', error);
    this.failed.emit();
  }
}
