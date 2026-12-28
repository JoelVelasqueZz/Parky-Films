import { SlicePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';

import { Toaster } from '../../../shared/toast/toaster';
import { Reward, RewardApi, RewardsStats } from '../../rewards/reward-api';
import { paging } from '../catalog/paging';
import { RewardForm, RewardSubmission } from './reward-form/reward-form';
import { CATEGORIES, isOutOfStock, needsStock, TYPES } from './reward-options';

const PAGE_BUTTONS = 5;

/** Catálogo de recompensas del programa de puntos */
@Component({
  selector: 'app-admin-rewards',
  templateUrl: './admin-rewards.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, RewardForm, SlicePipe]
})
export class AdminRewards {
  private readonly rewardApi = inject(RewardApi);
  private readonly toaster = inject(Toaster);

  protected readonly form = viewChild.required(RewardForm);

  private readonly rewards = signal<Reward[]>([]);
  private readonly categories = signal<string[]>([]);
  protected readonly stats = signal<RewardsStats>({
    totalRecompensas: 0,
    recompensasActivas: 0,
    totalCanjes: 0,
    puntosCanjeados: 0
  });
  /** Cargando la lista o guardando un cambio */
  protected readonly loading = signal(true);

  protected readonly searchTerm = signal('');
  protected readonly categoryFilter = signal('');
  protected readonly statusFilter = signal('');
  protected readonly hasFilters = computed(() => !!(this.searchTerm() || this.categoryFilter() || this.statusFilter()));

  protected readonly categoryOptions = CATEGORIES;
  protected readonly needsStock = needsStock;

  protected readonly cards = computed(() => {
    const stats = this.stats();
    return [
      {
        label: 'Total Recompensas',
        value: stats.totalRecompensas,
        icon: 'fas fa-gift',
        color: 'bg-primary text-white'
      },
      {
        label: 'Activas',
        value: stats.recompensasActivas,
        icon: 'fas fa-check-circle',
        color: 'bg-success text-white'
      },
      { label: 'Total Canjes', value: stats.totalCanjes, icon: 'fas fa-exchange-alt', color: 'bg-warning text-dark' },
      {
        label: 'Categorías',
        value: this.categories().length || CATEGORIES.length,
        icon: 'fas fa-tags',
        color: 'bg-info text-white'
      }
    ];
  });

  protected readonly filtered = computed(() => {
    const term = this.searchTerm().trim() ? this.searchTerm().toLowerCase() : '';
    const category = this.categoryFilter();
    const status = this.statusFilter();

    return this.rewards().filter(
      (reward) =>
        (!term || reward.nombre.toLowerCase().includes(term) || reward.descripcion.toLowerCase().includes(term)) &&
        (!category || reward.categoria === category) &&
        (status !== 'disponible' || reward.disponible) &&
        (status !== 'no_disponible' || !reward.disponible) &&
        (status !== 'sin_stock' || isOutOfStock(reward))
    );
  });

  protected readonly pager = paging(this.filtered, 'first');

  protected readonly shownRange = computed(() => {
    const size = this.pager.perPage();
    const page = this.pager.page();
    const total = this.filtered().length;
    return `${(page - 1) * size + 1} - ${Math.min(page * size, total)} de ${total}`;
  });

  /** Hasta cinco botones, con la página actual en el centro cuando se puede */
  protected readonly visiblePages = computed(() => {
    const total = this.pager.totalPages();
    let first = Math.max(1, this.pager.page() - Math.floor(PAGE_BUTTONS / 2));
    const last = Math.min(total, first + PAGE_BUTTONS - 1);
    first = Math.max(1, last - PAGE_BUTTONS + 1);
    return Array.from({ length: last - first + 1 }, (_, index) => first + index);
  });

  constructor() {
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.loadRewards();
    this.rewardApi.getCategories().subscribe((categories) => this.categories.set(categories));
    this.rewardApi.getRewardsStats().subscribe((stats) => this.stats.set(stats));
  }

  private loadRewards(): void {
    this.rewardApi.getAllRewards().subscribe((rewards) => {
      this.rewards.set(rewards);
      this.loading.set(false);
    });
  }

  protected goToPage(page: number): void {
    if (page >= 1 && page <= this.pager.totalPages()) this.pager.page.set(page);
  }

  protected clearFilters(): void {
    this.searchTerm.set('');
    this.categoryFilter.set('');
    this.statusFilter.set('');
  }

  protected save({ id, data }: RewardSubmission): void {
    const request = id ? this.rewardApi.updateReward(id, data) : this.rewardApi.createReward(data);

    this.loading.set(true);
    request.subscribe((success) => {
      this.loading.set(false);
      if (!success) {
        this.toaster.showError(`No se pudo ${id ? 'actualizar' : 'crear'} la recompensa`);
        return;
      }
      this.toaster.showSuccess(`Recompensa ${id ? 'actualizada' : 'creada'} correctamente`);
      this.form().close();
      this.loadRewards();
    });
  }

  protected remove(reward: Reward): void {
    if (!confirm(`¿Estás seguro de que quieres eliminar la recompensa "${reward.nombre}"?`)) return;

    this.loading.set(true);
    this.rewardApi.deleteReward(reward.id!).subscribe((success) => {
      this.loading.set(false);
      if (!success) {
        this.toaster.showError('No se pudo eliminar la recompensa');
        return;
      }
      this.toaster.showSuccess('Recompensa eliminada correctamente');
      this.loadRewards();
    });
  }

  protected toggle(reward: Reward): void {
    const disponible = !reward.disponible;

    this.rewardApi.updateReward(reward.id!, { ...reward, disponible }).subscribe((success) => {
      if (!success) {
        this.toaster.showError('No se pudo cambiar el estado');
        return;
      }
      this.rewards.update((rewards) => rewards.map((item) => (item.id === reward.id ? { ...item, disponible } : item)));
      this.toaster.showSuccess(`Recompensa ${disponible ? 'activada' : 'desactivada'} correctamente`);
    });
  }

  protected categoryOf({ categoria }: Reward) {
    return (
      CATEGORIES.find((category) => category.value === categoria) ?? {
        label: categoria,
        icon: 'fas fa-tag',
        color: 'bg-info'
      }
    );
  }

  protected typeOf({ tipo }: Reward) {
    return TYPES.find((type) => type.value === tipo) ?? { label: tipo, icon: 'fas fa-question' };
  }

  protected statusOf(reward: Reward): { label: string; color: string } {
    if (!reward.disponible) return { label: 'Inactiva', color: 'bg-danger' };
    if (isOutOfStock(reward)) return { label: 'Sin Stock', color: 'bg-warning text-dark' };
    return { label: 'Activa', color: 'bg-success' };
  }

  protected stockColor({ stock }: Reward): string {
    if (stock === null || stock === undefined) return '';
    if (stock <= 0) return 'text-danger';
    return stock <= 5 ? 'text-warning' : 'text-success';
  }
}
