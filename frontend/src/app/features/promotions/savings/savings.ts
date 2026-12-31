import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { Saving } from '../promotion-api';

/** Lo que ahorraron las promociones. Los precios de la compra ya lo tienen descontado */
@Component({
  selector: 'app-savings',
  template: `
    @for (saving of savings(); track saving.clave) {
      <p>
        <span>{{ saving.nombre }}</span> <b>Ahorras {{ saving.ahorro | currency: 'USD' }}</b>
      </p>
    }
  `,
  styleUrl: './savings.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CurrencyPipe]
})
export class Savings {
  readonly savings = input.required<Saving[]>();
}
