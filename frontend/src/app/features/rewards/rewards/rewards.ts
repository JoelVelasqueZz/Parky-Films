import { CurrencyPipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';

import { AuthSession } from '../../../core/auth/auth-session';
import { closeModal, openModal } from '../../../shared/modal';
import { RevealOnView } from '../../../shared/motion';
import { Toaster } from '../../../shared/toast/toaster';
import { PointsApi } from '../points-api';
import { RedemptionCode, Reward, RewardApi } from '../reward-api';
import { Confirmer } from '../../../shared/confirm/confirmer';

type View = 'catalog' | 'my-rewards';
type Order = 'puntos-asc' | 'puntos-desc' | 'nombre' | 'categoria';

const CATEGORY_NAMES: Record<string, string> = {
  peliculas: 'Películas',
  bar: 'Bar & Snacks',
  especial: 'Especiales',
  descuentos: 'Descuentos',
  todas: 'Todas las categorías'
};

const SORTERS: Record<Order, (a: Reward, b: Reward) => number> = {
  'puntos-asc': (a, b) => a.puntosRequeridos - b.puntosRequeridos,
  'puntos-desc': (a, b) => b.puntosRequeridos - a.puntosRequeridos,
  nombre: (a, b) => a.nombre.localeCompare(b.nombre),
  categoria: (a, b) => a.categoria.localeCompare(b.categoria)
};

const MODAL_ID = 'rewardModal';

@Component({
  selector: 'app-rewards',
  templateUrl: './rewards.html',
  styleUrl: './rewards.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, RevealOnView, DecimalPipe, CurrencyPipe]
})
export class Rewards implements OnInit {
  private readonly confirmer = inject(Confirmer);
  protected readonly auth = inject(AuthSession);
  private rewardApi = inject(RewardApi);
  private pointsApi = inject(PointsApi);
  private toaster = inject(Toaster);
  private router = inject(Router);
  private destroyRef = inject(DestroyRef);

  protected readonly points = this.pointsApi.points;
  protected readonly loading = signal(true);
  protected readonly redeeming = signal(false);
  private readonly rewards = signal<Reward[]>([]);
  protected readonly categories = signal<string[]>([]);
  protected readonly redemptions = signal<RedemptionCode[]>([]);
  protected readonly activeRedemptions = computed(() => this.redemptions().filter((r) => this.isActive(r)));
  protected readonly view = signal<View>('catalog');
  protected readonly selected = signal<Reward | null>(null);

  protected readonly category = signal('todas');
  protected readonly order = signal<Order>('puntos-asc');
  protected readonly search = signal('');
  protected readonly onlyAffordable = signal(false);

  protected readonly hasFilters = computed(
    () =>
      this.category() !== 'todas' ||
      this.search().trim() !== '' ||
      this.onlyAffordable() ||
      this.order() !== 'puntos-asc'
  );

  protected readonly visibleRewards = computed(() => {
    const category = this.category();
    const term = this.search().trim().toLowerCase();
    return this.rewards()
      .filter((reward) => reward.disponible)
      .filter((reward) => category === 'todas' || reward.categoria === category)
      .filter((reward) => !term || `${reward.nombre}\n${reward.descripcion}`.toLowerCase().includes(term))
      .filter((reward) => !this.onlyAffordable() || this.canAfford(reward))
      .sort(SORTERS[this.order()]);
  });

  ngOnInit(): void {
    if (!this.auth.isLoggedIn()) {
      this.toaster.showError('Debes iniciar sesión para ver las recompensas');
      this.router.navigate(['/login']);
      return;
    }
    this.loadPoints();
    this.loadRewards();
    this.loadCategories();
    this.loadRedemptions();
  }

  private loadPoints(): void {
    this.pointsApi.getUserPoints().pipe(takeUntilDestroyed(this.destroyRef)).subscribe();
  }

  private loadRewards(): void {
    this.rewardApi
      .getAllRewards()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((rewards) => {
        this.rewards.set(rewards);
        this.loading.set(false);
      });
  }

  private loadCategories(): void {
    this.rewardApi
      .getCategories()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((categories) => this.categories.set(['todas', ...categories]));
  }

  private loadRedemptions(): void {
    this.rewardApi
      .getUserRedemptions()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((redemptions) => this.redemptions.set(redemptions));
  }

  protected clearFilters(): void {
    this.category.set('todas');
    this.order.set('puntos-asc');
    this.search.set('');
    this.onlyAffordable.set(false);
  }

  protected canAfford(reward: Reward): boolean {
    return this.points() >= reward.puntosRequeridos;
  }

  protected inStock(reward: Reward): boolean {
    return reward.disponible && !this.isSoldOut(reward);
  }

  protected isSoldOut(reward: Reward): boolean {
    return reward.stock != null && reward.stock <= 0;
  }

  protected isLowStock(reward: Reward): boolean {
    return reward.stock != null && reward.stock > 0 && reward.stock <= 10;
  }

  protected canRedeem(reward: Reward): boolean {
    return this.canAfford(reward) && this.inStock(reward) && !this.redeeming();
  }

  protected progress(reward: Reward): number {
    return this.canAfford(reward) ? 100 : Math.round((this.points() / reward.puntosRequeridos) * 100);
  }

  protected openReward(reward: Reward): void {
    this.selected.set(reward);
    openModal(MODAL_ID);
  }

  protected async confirmRedeem(): Promise<void> {
    const reward = this.selected();
    if (!reward) return;
    const confirmed = await this.confirmer.confirm(
      `¿Canjear «${reward.nombre}»?`,
      'Canjear',
      `Usarás ${reward.puntosRequeridos} puntos. No se puede deshacer.`
    );
    if (confirmed) this.redeem(reward);
  }

  private redeem(reward: Reward): void {
    this.redeeming.set(true);
    this.rewardApi
      .redeemReward(reward.id!)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((result) => {
        this.redeeming.set(false);
        if (!result.success) {
          this.toaster.showError(result.message);
          return;
        }
        this.toaster.showSuccess(result.message);
        closeModal(MODAL_ID);
        this.selected.set(null);
        if (result.codigo) this.showCode(result.codigo);
        this.loadPoints();
        this.loadRedemptions();
        setTimeout(() => this.view.set('my-rewards'), 2000);
      });
  }

  private showCode(code: string): void {
    this.confirmer.tell(
      'Canje listo',
      `Tu código es ${code}.`,
      'Muéstralo en el cine. Lo tienes también en «Mis canjes».'
    );
  }

  protected async markAsUsed(redemption: RedemptionCode): Promise<void> {
    const confirmed = await this.confirmer.confirm(
      `¿Marcar «${redemption.recompensa.nombre}» como usado?`,
      'Marcar como usado',
      `Código ${redemption.codigo}`
    );
    if (!confirmed) return;

    this.rewardApi
      .markCodeAsUsed(redemption.codigo)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((result) => {
        if (!result.success) {
          this.toaster.showError(result.message);
          return;
        }
        this.toaster.showSuccess('Canje marcado como usado');
        this.loadRedemptions();
      });
  }

  protected copyCode(code: string): void {
    const copied = () => this.toaster.showSuccess('Código copiado al portapapeles');
    navigator.clipboard.writeText(code).then(copied, () => {
      // Sin permiso para el portapapeles (por ejemplo, fuera de https)
      const textArea = document.createElement('textarea');
      textArea.value = code;
      document.body.appendChild(textArea);
      textArea.select();
      document.execCommand('copy');
      textArea.remove();
      copied();
    });
  }

  protected isExpired(date: string): boolean {
    return new Date(date) <= new Date();
  }

  protected isActive(redemption: RedemptionCode): boolean {
    return !redemption.usado && !this.isExpired(redemption.fechaVencimiento);
  }

  protected status(redemption: RedemptionCode): string {
    if (redemption.usado) return 'Usado';
    return this.isActive(redemption) ? 'Activo' : 'Expirado';
  }

  protected formatDate(date: string): string {
    return new Date(date).toLocaleDateString('es-ES', { year: 'numeric', month: 'short', day: 'numeric' });
  }

  protected categoryName(category: string): string {
    return CATEGORY_NAMES[category] || category;
  }

  /** Sin imagen queda el fondo de la tarjeta */
  protected hideImage(event: Event): void {
    (event.target as HTMLImageElement).style.visibility = 'hidden';
  }

  protected goToAdmin(): void {
    this.router.navigate(['/admin/rewards']);
  }

  protected goToHistory(): void {
    this.router.navigate(['/points-history']);
  }
}
