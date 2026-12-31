import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';

import { Confirmer } from '../../../shared/confirm/confirmer';
import { ImageFallback } from '../../../shared/poster';
import { Savings } from '../../promotions/savings/savings';
import { CartStore, MAX_PER_PRODUCT } from '../cart-store';
import { HoldStore } from '../hold-store';
import { PurchaseQuote } from '../purchase-quote';
import { PurchaseSteps } from '../purchase-steps/purchase-steps';
import { formatShowtimeDate } from '../showtime-api';
import { SHOW_ID_NOTICE, ticketLabel } from '../tickets';

@Component({
  selector: 'app-shopping-cart',
  templateUrl: './shopping-cart.html',
  styleUrl: './shopping-cart.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Savings, RouterLink, ImageFallback, PurchaseSteps, CurrencyPipe],
  providers: [PurchaseQuote]
})
export class ShoppingCart {
  private confirmer = inject(Confirmer);
  protected readonly cart = inject(CartStore);
  protected readonly holds = inject(HoldStore);
  protected readonly pricing = inject(PurchaseQuote);

  protected readonly quote = this.pricing.quote;
  protected readonly count = computed(() => this.cart.count() + (this.holds.hold()?.asientos.length ?? 0));
  /** Los asientos con lo que cuestan; al responder el servidor, ya con promociones */
  protected readonly tickets = computed(() => {
    const quoted = new Map(this.quote()?.entradas.map((ticket) => [ticket.asientoId, ticket.precio]));
    return (this.holds.hold()?.asientos ?? []).map((seat) => ({
      ...seat,
      final: quoted.get(seat.asientoId) ?? seat.precio
    }));
  });
  protected readonly ticketsTotal = computed(() => this.tickets().reduce((total, ticket) => total + ticket.final, 0));
  protected readonly reducedFare = computed(() =>
    this.holds.hold()?.asientos.some((seat) => seat.tipoEntrada !== 'adulto')
  );

  protected readonly maxQuantity = MAX_PER_PRODUCT;
  protected readonly formatDate = formatShowtimeDate;
  protected readonly ticketLabel = ticketLabel;
  protected readonly idNotice = SHOW_ID_NOTICE;

  protected async clear(): Promise<void> {
    const confirmed = await this.confirmer.ask({
      title: '¿Vaciar el carrito?',
      lines: [
        this.holds.hold()
          ? 'Se quitarán los productos del bar y tus asientos quedarán libres.'
          : 'Se quitarán todos los productos que elegiste.'
      ],
      accept: 'Vaciar carrito',
      reject: 'Cancelar'
    });
    if (!confirmed) return;
    this.cart.clear();
    await this.holds.release();
  }
}
