import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { CurrencyPipe, DecimalPipe } from '@angular/common';

import { ImageFallback } from '../../../shared/poster';
import { PosterTint } from '../../../shared/poster-tint';
import { Reward, isSoldOut } from '../reward-api';

const LOW_STOCK = 10;

/** Un vale: el talón se llena de amarillo según los puntos que se tienen, y lleno se puede canjear */
@Component({
  selector: 'app-reward-card',
  templateUrl: './reward-card.html',
  styleUrl: './reward-card.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CurrencyPipe, DecimalPipe, ImageFallback, PosterTint]
})
export class RewardCard {
  readonly reward = input.required<Reward>();
  readonly points = input.required<number>();
  readonly choose = output<void>();

  protected readonly soldOut = computed(() => isSoldOut(this.reward()));
  protected readonly missing = computed(() => Math.max(0, this.reward().puntosRequeridos - this.points()));
  protected readonly ready = computed(() => !this.soldOut() && this.missing() === 0);
  protected readonly lowStock = computed(() => !this.soldOut() && (this.reward().stock ?? Infinity) <= LOW_STOCK);
  protected readonly progress = computed(() => {
    if (this.soldOut()) return 0;
    return this.missing() ? Math.floor((this.points() / this.reward().puntosRequeridos) * 100) : 100;
  });
}
