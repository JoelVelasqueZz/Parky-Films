import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';

import { errorMessage } from '../../../core/http/api-error';
import { Toaster } from '../../../shared/toast/toaster';
import { BarApi, BarProduct } from '../../bar/bar-api';
import { AdminPromotion, PromotionApi } from '../../promotions/promotion-api';

/** Encender y apagar las promociones. Lo que descuenta cada una lo decide el servidor */
@Component({
  selector: 'app-admin-promotions',
  templateUrl: './admin-promotions.html',
  styleUrl: './admin-promotions.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, RouterLink]
})
export class AdminPromotions {
  private readonly api = inject(PromotionApi);
  private readonly toaster = inject(Toaster);

  protected readonly promotions = signal<AdminPromotion[]>([]);
  protected readonly combos = signal<BarProduct[]>([]);
  protected readonly loading = signal(true);
  protected readonly saving = signal<string | null>(null);

  constructor() {
    this.load();
    inject(BarApi)
      .getAll()
      .subscribe((products) => this.combos.set(products.filter((product) => product.esCombo)));
  }

  private load(): void {
    this.loading.set(true);
    this.api.getAll().subscribe({
      next: (promotions) => {
        this.promotions.set(promotions);
        this.loading.set(false);
      },
      error: (error) => {
        this.toaster.showError(errorMessage(error, 'No se pudieron cargar las promociones'));
        this.loading.set(false);
      }
    });
  }

  protected toggle(promotion: AdminPromotion): void {
    const activa = !promotion.activa;
    this.save(promotion, { activa }, `«${promotion.nombre}» está ${activa ? 'activa' : 'apagada'}`);
  }

  protected chooseProduct(promotion: AdminPromotion, productoId: number): void {
    this.save(promotion, { productoId }, 'Combo cambiado');
  }

  private save(promotion: AdminPromotion, changes: { activa?: boolean; productoId?: number }, done: string): void {
    this.saving.set(promotion.clave);
    this.api.update(promotion.clave, changes).subscribe({
      next: (updated) => {
        this.promotions.update((all) => all.map((item) => (item.clave === updated.clave ? updated : item)));
        this.toaster.showSuccess(done);
        this.saving.set(null);
      },
      error: (error) => {
        this.toaster.showError(errorMessage(error, 'No se pudo guardar'));
        this.saving.set(null);
        // El control ya cambió en la pantalla: se vuelve a dibujar con lo que sigue guardado
        this.load();
      }
    });
  }
}
