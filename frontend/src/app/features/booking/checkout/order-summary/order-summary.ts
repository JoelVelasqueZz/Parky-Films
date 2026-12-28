import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { Quote, QuotedProduct } from '../../checkout-api';

/** El pedido con el desglose que calculó el servidor */
@Component({
  selector: 'app-order-summary',
  templateUrl: './order-summary.html',
  styleUrl: './order-summary.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CurrencyPipe]
})
export class OrderSummary {
  readonly quote = input.required<Quote>();
  readonly pointsHelp = output<void>();

  protected options({ tamano, extras }: QuotedProduct): string {
    const size = tamano ? `Tamaño: ${tamano.nombre}` : '';
    const added = extras.length ? `Extras: ${extras.map((extra) => extra.nombre).join(', ')}` : '';
    return [size, added].filter(Boolean).join(' | ');
  }
}
