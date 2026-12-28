import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input, model } from '@angular/core';
import { FormsModule } from '@angular/forms';

/** Valores con los que se calcula una compra */
export interface PurchaseRates {
  servicePercent: number;
  taxPercent: number;
  pointsPerDollar: number;
  ticketPrice: number;
  vipMultiplier: number;
}

/** Muestra cuánto pagaría un cliente con los valores que hay en pantalla */
@Component({
  selector: 'app-purchase-simulator',
  templateUrl: './purchase-simulator.html',
  styleUrls: ['./purchase-simulator.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { role: 'complementary', 'aria-labelledby': 'sim-titulo' },
  imports: [CurrencyPipe, FormsModule]
})
export class PurchaseSimulator {
  readonly rates = input.required<PurchaseRates>();
  readonly subtotal = model.required<number>();

  protected readonly purchase = computed(() => {
    const rates = this.rates();
    const subtotal = Math.max(Number(this.subtotal()) || 0, 0);
    const serviceFee = (subtotal * rates.servicePercent) / 100;
    const taxes = ((subtotal + serviceFee) * rates.taxPercent) / 100;
    const total = subtotal + serviceFee + taxes;

    return {
      subtotal,
      serviceFee,
      taxes,
      total,
      points: Math.floor(total * rates.pointsPerDollar),
      ticket: rates.ticketPrice,
      vipTicket: rates.ticketPrice * rates.vipMultiplier
    };
  });
}
