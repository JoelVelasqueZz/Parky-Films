import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import { Savings } from '../../../promotions/savings/savings';
import { Quote, QuotedProduct } from '../../checkout-api';

/** El pedido con el desglose que calculó el servidor */
@Component({
  selector: 'app-order-summary',
  templateUrl: './order-summary.html',
  styleUrl: './order-summary.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CurrencyPipe, Savings]
})
export class OrderSummary {
  readonly quote = input.required<Quote>();
  readonly pointsHelp = output<void>();

  /** En el teléfono el detalle empieza plegado, para que el formulario quede a la vista */
  protected readonly wide = window.matchMedia('(min-width: 1001px)').matches;
  protected readonly contents = computed(() => {
    const { entradas, productos } = this.quote();
    const units = productos.reduce((sum, product) => sum + product.cantidad, 0);
    return [
      entradas.length && `${entradas.length} entrada${entradas.length === 1 ? '' : 's'}`,
      units && `${units} producto${units === 1 ? '' : 's'} del bar`
    ]
      .filter(Boolean)
      .join(' y ');
  });

  protected options({ tamano, extras }: QuotedProduct): string {
    const size = tamano ? `Tamaño: ${tamano.nombre}` : '';
    const added = extras.length ? `Extras: ${extras.map((extra) => extra.nombre).join(', ')}` : '';
    return [size, added].filter(Boolean).join(' | ');
  }
}
