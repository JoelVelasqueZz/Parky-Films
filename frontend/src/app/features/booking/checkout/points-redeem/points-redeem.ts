import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { FormsModule } from '@angular/forms';

import { PointsDiscount } from '../../order-api';

@Component({
  selector: 'app-points-redeem',
  templateUrl: './points-redeem.html',
  styleUrl: './points-redeem.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, CurrencyPipe]
})
export class PointsRedeem {
  readonly available = input.required<number>();
  /** Máximo que admite esta compra */
  readonly max = input.required<number>();
  readonly amount = input.required<number | null>();
  readonly applied = input.required<PointsDiscount | null>();
  readonly applying = input(false);

  readonly amountChange = output<number | null>();
  readonly apply = output<void>();
  readonly remove = output<void>();
}
