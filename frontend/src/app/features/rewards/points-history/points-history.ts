import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { formatDateTime } from '../../../shared/dates';
import { Toaster } from '../../../shared/toast/toaster';
import { PointsApi, PointsTransaction } from '../points-api';

const PAGE_SIZE = 20;

type Filter = 'all' | 'ganancia' | 'uso' | 'cancelacion';

const isCancellation = ({ tipo }: PointsTransaction) => tipo === 'devolucion' || tipo === 'reverso';

@Component({
  selector: 'app-points-history',
  templateUrl: './points-history.html',
  styleUrl: './points-history.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink]
})
export class PointsHistory implements OnInit {
  private pointsApi = inject(PointsApi);
  private toaster = inject(Toaster);

  protected readonly points = signal(0);
  protected readonly loading = signal(true);
  protected readonly hasMore = signal(false);
  private readonly page = signal(1);
  private readonly transactions = signal<PointsTransaction[]>([]);

  protected readonly filters: { value: Filter; label: string }[] = [
    { value: 'all', label: 'Todos' },
    { value: 'ganancia', label: 'Ganados' },
    { value: 'uso', label: 'Usados' },
    { value: 'cancelacion', label: 'Por cancelaciones' }
  ];
  protected readonly filter = signal<Filter>('all');
  protected readonly filtered = computed(() => {
    const filter = this.filter();
    return this.transactions().filter(
      (t) => filter === 'all' || t.tipo === filter || (filter === 'cancelacion' && isCancellation(t))
    );
  });
  protected readonly earned = computed(() => this.total('ganancia'));
  protected readonly used = computed(() => this.total('uso'));

  /** Suma puntos al saldo */
  protected adds({ tipo }: PointsTransaction): boolean {
    return tipo === 'ganancia' || tipo === 'devolucion';
  }

  protected readonly formatDate = formatDateTime;

  ngOnInit(): void {
    this.loadPoints();
    this.load();
  }

  protected loadMore(): void {
    this.load(this.page() + 1);
  }

  protected refresh(): void {
    this.loadPoints();
    this.load();
    this.toaster.showInfo('Datos actualizados');
  }

  /** Lo que suman los movimientos cargados de un tipo */
  private total(kind: PointsTransaction['tipo']): number {
    return this.transactions()
      .filter((t) => t.tipo === kind)
      .reduce((sum, t) => sum + t.puntos, 0);
  }

  private loadPoints(): void {
    this.pointsApi.getUserPoints().subscribe(({ puntosActuales }) => this.points.set(puntosActuales));
  }

  private load(page = 1): void {
    this.loading.set(true);
    this.pointsApi.getPointsHistory(page, PAGE_SIZE).subscribe((transactions) => {
      this.transactions.update((shown) => (page === 1 ? transactions : [...shown, ...transactions]));
      this.hasMore.set(transactions.length === PAGE_SIZE);
      this.page.set(page);
      this.loading.set(false);
    });
  }
}
