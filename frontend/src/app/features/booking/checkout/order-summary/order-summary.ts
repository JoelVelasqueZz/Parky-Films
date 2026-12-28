import { CurrencyPipe, SlicePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { Totals } from '../../pricing';
import { CartItem } from '../../cart-store';
import { PointsDiscount } from '../../order-api';

@Component({
  selector: 'app-order-summary',
  templateUrl: './order-summary.html',
  styleUrl: './order-summary.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CurrencyPipe, SlicePipe]
})
export class OrderSummary {
  readonly items = input.required<CartItem[]>();
  readonly totals = input.required<Totals>();
  /** Lo que se paga, ya con el descuento de puntos */
  readonly total = input.required<number>();
  readonly discount = input.required<PointsDiscount | null>();
  readonly pointsUsed = input.required<number | null>();
  readonly pointsAvailable = input.required<number>();
  readonly pointsToEarn = input.required<number>();
  readonly canAskAboutPoints = input(false);

  readonly pointsHelp = output<void>();

  protected name(item: CartItem): string {
    return item.nombre || item.barProduct?.nombre || 'Producto del bar';
  }

  protected options({ barOptions }: CartItem): string {
    const size = barOptions?.tamano ? `Tamaño: ${barOptions.tamano.nombre}` : '';
    const extras = barOptions?.extras?.length ? `Extras: ${barOptions.extras.map((e) => e.nombre).join(', ')}` : '';
    return [size, extras].filter(Boolean).join(' | ');
  }
}
