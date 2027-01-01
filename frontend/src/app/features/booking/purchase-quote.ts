import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { catchError, map, of, switchMap, tap } from 'rxjs';

import { apiError, errorMessage } from '../../core/http/api-error';
import { Toaster } from '../../shared/toast/toaster';
import { CartStore } from './cart-store';
import { CheckoutApi, Purchase, Quote } from './checkout-api';
import { HoldStore } from './hold-store';

/** El precio de lo que hay en la reserva y el carrito, calculado por el servidor cada vez que algo cambia */
@Injectable()
export class PurchaseQuote {
  private api = inject(CheckoutApi);
  private cart = inject(CartStore);
  private holds = inject(HoldStore);
  private toaster = inject(Toaster);

  readonly points = signal(0);
  /** El día en que se retira un pedido solo del bar. Hay promociones que dependen de él */
  readonly pickup = signal('');
  private readonly attempt = signal(0);

  readonly isEmpty = computed(() => !this.holds.hold() && this.cart.items().length === 0);
  readonly purchase = computed<Purchase>(() => ({
    reservaId: this.holds.hold()?.id ?? null,
    productos: this.cart.items().map(({ productoId, cantidad, tamanoId, extrasIds, notas }) => ({
      productoId,
      cantidad,
      tamanoId,
      extrasIds,
      notas
    })),
    puntos: this.points(),
    ...(this.pickup() && !this.holds.hold() && { retiro: this.pickup() })
  }));

  readonly quote = signal<Quote | null>(null);
  readonly loading = signal(true);
  readonly error = signal('');
  /** Lo que impide vender un producto, por su línea del carrito */
  readonly problems = signal(new Map<string, string>());
  private readonly prices = signal(new Map<string, Quote['productos'][number]>());

  constructor() {
    toObservable(computed(() => ({ purchase: this.purchase(), attempt: this.attempt() })))
      .pipe(
        tap(() => this.loading.set(true)),
        switchMap(({ purchase }) => {
          if (this.isEmpty()) return of(null);
          const ids = this.cart.items().map((item) => item.id);
          return this.api.quote(purchase).pipe(
            tap((quote) => this.accept(quote, ids)),
            map(() => null),
            catchError((error: HttpErrorResponse) => of(this.reject(error, ids)))
          );
        }),
        takeUntilDestroyed()
      )
      .subscribe(() => this.loading.set(false));
  }

  /** El producto con su precio, según su línea del carrito */
  product(id: string): Quote['productos'][number] | undefined {
    return this.prices().get(id);
  }

  reload(): void {
    this.attempt.update((attempt) => attempt + 1);
  }

  private accept(quote: Quote, ids: string[]): void {
    this.quote.set(quote);
    this.prices.set(new Map(ids.map((id, i) => [id, quote.productos[i]])));
    this.problems.set(new Map());
    this.error.set('');
  }

  private reject(error: HttpErrorResponse, ids: string[]): null {
    const { code, fields } = apiError(error);
    this.quote.set(null);
    this.error.set(errorMessage(error, 'No pudimos calcular el total. Revisa tu conexión.'));

    if (code === 'PRODUCT_UNAVAILABLE') {
      const problems = (fields ?? []).map(
        ({ field, message }) => [ids[Number(field.match(/\d+/)?.[0])], message] as const
      );
      this.problems.set(new Map(problems));
    } else if (code === 'HOLD_EXPIRED') {
      this.toaster.showWarning(this.error(), 8000);
      this.holds.forget();
    } else if (this.points() > 0 && ['INSUFFICIENT_POINTS', 'TOO_MANY_POINTS'].includes(code ?? '')) {
      // El saldo o la compra cambiaron: se vuelve a calcular sin puntos
      this.toaster.showWarning(this.error());
      this.points.set(0);
    }
    return null;
  }
}
