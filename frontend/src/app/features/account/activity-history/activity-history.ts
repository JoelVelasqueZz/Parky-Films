import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { AuthSession } from '../../../core/auth/auth-session';
import { dayOf, timeAgo } from '../../../shared/dates';
import { Toaster } from '../../../shared/toast/toaster';
import { HistoryApi, HistoryItem } from '../history-api';
import { Confirmer } from '../../../shared/confirm/confirmer';

const PAGE_SIZE = 10;
const DAY = 24 * 60 * 60 * 1000;

type TypeFilter = 'todas' | HistoryItem['tipoAccion'];
type DateFilter = 'todas' | 'hoy' | 'semana' | 'mes';

@Component({
  selector: 'app-activity-history',
  templateUrl: './activity-history.html',
  styleUrl: './activity-history.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink]
})
export class ActivityHistory implements OnInit {
  private readonly confirmer = inject(Confirmer);
  private auth = inject(AuthSession);
  private historyApi = inject(HistoryApi);
  private router = inject(Router);
  private toaster = inject(Toaster);

  protected readonly items = signal<HistoryItem[]>([]);
  protected readonly loading = signal(true);
  protected readonly type = signal<TypeFilter>('todas');
  protected readonly range = signal<DateFilter>('todas');
  protected readonly page = signal(1);
  private readonly hasMore = signal(false);
  protected readonly pages = computed(() =>
    Array.from({ length: this.page() + (this.hasMore() ? 1 : 0) }, (_, i) => i + 1)
  );

  protected readonly types: { value: TypeFilter; label: string }[] = [
    { value: 'todas', label: 'Todas' },
    { value: 'vista', label: 'Vistas' },
    { value: 'comprada', label: 'Compradas' }
  ];
  protected readonly ranges: { value: DateFilter; label: string }[] = [
    { value: 'todas', label: 'Todas' },
    { value: 'hoy', label: 'Hoy' },
    { value: 'semana', label: 'Esta semana' },
    { value: 'mes', label: 'Este mes' }
  ];

  protected readonly filtering = computed(() => this.type() !== 'todas' || this.range() !== 'todas');
  protected readonly timeAgo = timeAgo;

  ngOnInit(): void {
    this.load();
  }

  protected filterByType(type: TypeFilter): void {
    this.type.set(type);
    this.page.set(1);
    this.load();
  }

  protected filterByRange(range: DateFilter): void {
    this.range.set(range);
    this.page.set(1);
    this.load();
  }

  protected clearFilters(): void {
    this.type.set('todas');
    this.filterByRange('todas');
  }

  protected goTo(page: number): void {
    if (page < 1 || page > this.pages().length || page === this.page()) return;
    this.page.set(page);
    this.load();
  }

  protected open(item: HistoryItem): void {
    const user = this.auth.user();
    if (user) {
      const entry: HistoryItem = { ...item, fechaVista: new Date().toISOString(), tipoAccion: 'vista' };
      this.historyApi.add(user.id, entry).subscribe();
    }
    this.router.navigate(['/movie', item.peliculaId]);
  }

  protected async clear(): Promise<void> {
    if (!(await this.confirmer.confirm('¿Borrar todo tu historial?', 'Borrar', 'No se puede deshacer.'))) return;

    this.historyApi.clear().subscribe((cleared) => {
      if (!cleared) {
        this.toaster.showError('Error al eliminar el historial');
        return;
      }
      this.items.set([]);
      this.page.set(1);
      this.hasMore.set(false);
      this.toaster.showSuccess('Historial eliminado correctamente');
    });
  }

  private load(): void {
    this.loading.set(true);
    const options = {
      limit: PAGE_SIZE,
      offset: (this.page() - 1) * PAGE_SIZE,
      tipoAccion: this.type() === 'todas' ? undefined : (this.type() as HistoryItem['tipoAccion']),
      ...dateRange(this.range())
    };

    this.historyApi.getMine(options).subscribe((items) => {
      this.items.set(items);
      this.hasMore.set(items.length === PAGE_SIZE);
      this.loading.set(false);
    });
  }
}

/** Días que abarca cada filtro, en el formato que pide la API */
function dateRange(range: DateFilter): { fechaDesde?: string; fechaHasta?: string } {
  if (range === 'todas') return {};

  const today = new Date();
  const from = {
    hoy: new Date(today.getFullYear(), today.getMonth(), today.getDate()),
    semana: new Date(today.getTime() - 7 * DAY),
    mes: new Date(today.getTime() - 30 * DAY)
  }[range];

  return { fechaDesde: dayOf(from), fechaHasta: dayOf(today) };
}
