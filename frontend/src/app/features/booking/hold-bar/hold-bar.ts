import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { filter, map, startWith } from 'rxjs';

import { HoldStore, inPurchase } from '../hold-store';

/** Los asientos apartados y el tiempo que queda para pagarlos */
@Component({
  selector: 'app-hold-bar',
  templateUrl: './hold-bar.html',
  styleUrl: './hold-bar.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  host: { '(window:beforeunload)': 'warnBeforeClosing($event)' }
})
export class HoldBar {
  private router = inject(Router);
  protected readonly holds = inject(HoldStore);

  private readonly url = toSignal(
    this.router.events.pipe(
      filter((event) => event instanceof NavigationEnd),
      map(() => this.router.url),
      startWith(this.router.url)
    ),
    { requireSync: true }
  );

  protected readonly seats = computed(() =>
    this.holds
      .hold()
      ?.asientos.map((seat) => seat.asiento)
      .join(', ')
  );
  protected readonly urgent = computed(() => this.holds.secondsLeft() <= 60);
  protected readonly next = computed(() => {
    if (this.url().startsWith('/checkout')) return null;
    return this.url().startsWith('/cart')
      ? { path: '/checkout', label: 'Ir a pagar' }
      : { path: '/cart', label: 'Ver carrito' };
  });

  protected async release(): Promise<void> {
    const released = await this.holds.confirmLeaving('soltarlos');
    if (released && this.url().startsWith('/checkout')) this.router.navigate(['/cart']);
  }

  /** El navegador pregunta antes de cerrar o recargar. Si se cierra, la reserva vence sola */
  protected warnBeforeClosing(event: BeforeUnloadEvent): void {
    if (this.holds.hold() && inPurchase(this.url())) event.preventDefault();
  }
}
