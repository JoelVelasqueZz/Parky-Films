import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { ImageFallback } from '../../../shared/poster';
import { PosterTint } from '../../../shared/poster-tint';
import { BarApi, BarProduct, finalPrice, hasDiscount, isSoldOut } from '../../bar/bar-api';
import { PromotionCard } from '../promotion-card/promotion-card';
import { Promotion, PromotionApi } from '../promotion-api';

/** Ofertas y combos en una sola página */
@Component({
  selector: 'app-promotions',
  templateUrl: './promotions.html',
  styleUrl: './promotions.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CurrencyPipe, ImageFallback, PosterTint, PromotionCard, RouterLink]
})
export class Promotions {
  private readonly api = inject(PromotionApi);

  private readonly all = signal<Promotion[]>([]);
  protected readonly loading = signal(true);
  protected readonly failed = signal(false);
  protected readonly combos = signal<BarProduct[]>([]);

  protected readonly today = computed(() => this.all().filter((promotion) => promotion.hoy));
  protected readonly otherDays = computed(() => this.all().filter((promotion) => !promotion.hoy));

  protected readonly finalPrice = finalPrice;
  protected readonly hasDiscount = hasDiscount;

  constructor() {
    this.load();
    inject(BarApi)
      .getAll()
      .subscribe({
        next: (products) => this.combos.set(products.filter((product) => product.esCombo && !isSoldOut(product))),
        error: (error) => console.error('Error al cargar los combos:', error)
      });
  }

  protected load(): void {
    this.loading.set(true);
    this.failed.set(false);
    this.api.getCurrent().subscribe({
      next: (promotions) => {
        this.all.set(promotions);
        this.loading.set(false);
      },
      error: () => {
        this.failed.set(true);
        this.loading.set(false);
      }
    });
  }
}
