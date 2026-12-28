import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input, linkedSignal, output } from '@angular/core';
import { FormsModule } from '@angular/forms';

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
  readonly applied = input.required<number>();
  readonly busy = input(false);

  /** Cuántos puntos usar; 0 los quita */
  readonly apply = output<number>();

  protected readonly amount = linkedSignal<number | null>(() => this.applied() || null);
  protected readonly valid = computed(() => {
    const amount = this.amount() ?? 0;
    return Number.isInteger(amount) && amount > 0 && amount <= this.max();
  });
}
