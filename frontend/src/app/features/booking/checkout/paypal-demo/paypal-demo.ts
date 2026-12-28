import { CurrencyPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  inject,
  input,
  output,
  signal,
  viewChild
} from '@angular/core';

export type PaypalDemoStep = 'review' | 'paying' | 'approved';

const CONNECTING = 1500;

/** Ventana que imita el recorrido de PayPal. Nunca pide una contraseña y avisa que no se cobra dinero real */
@Component({
  selector: 'app-paypal-demo',
  templateUrl: './paypal-demo.html',
  styleUrl: './paypal-demo.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CurrencyPipe]
})
export class PaypalDemo {
  readonly total = input.required<number>();
  readonly name = input.required<string>();
  readonly email = input.required<string>();
  /** En qué va el pago: lo decide la página, que es quien cobra */
  readonly step = input.required<PaypalDemoStep>();

  readonly approve = output<void>();
  readonly cancelled = output<void>();

  protected readonly connecting = signal(true);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  constructor() {
    afterNextRender(() => this.dialog().nativeElement.showModal());
    const timer = setTimeout(() => this.connecting.set(false), CONNECTING);
    inject(DestroyRef).onDestroy(() => clearTimeout(timer));
  }

  /** Con Escape se cancela, salvo que ya se esté cobrando */
  protected dismiss(event: Event): void {
    event.preventDefault();
    if (this.step() === 'review') this.cancelled.emit();
  }
}
