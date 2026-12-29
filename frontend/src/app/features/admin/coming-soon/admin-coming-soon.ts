import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Observable } from 'rxjs';

import { AuthSession } from '../../../core/auth/auth-session';
import { rejectionReason } from '../../../core/http/api-error';
import { dateOnly } from '../../../shared/dates';
import { ReportTheme, saveListReport, shorten } from '../../../shared/pdf-report';
import { ImageFallback } from '../../../shared/poster';
import { Toaster } from '../../../shared/toast/toaster';
import { ComingSoonApi, ComingSoonMovie } from '../../movies/coming-soon-api';
import { AdminRefresh } from '../admin-refresh';
import { ConfirmDelete } from '../catalog/confirm-delete/confirm-delete';
import { genreColor, GENRES } from '../catalog/genres';
import { Pagination } from '../catalog/pagination/pagination';
import { paging } from '../catalog/paging';
import { Stat, StatCards } from '../catalog/stat-cards/stat-cards';
import { ReleaseDraft, ReleaseForm } from './release-form/release-form';

const REPORT_THEME: ReportTheme = {
  color: [40, 167, 69],
  ink: [255, 255, 255],
  tableColor: [40, 167, 69],
  section: 'Próximos Estrenos',
  footer: 'Próximos Estrenos'
};

const yearOf = (date: string) => dateOnly(date).getFullYear();
const formatDay = (date: string) => dateOnly(date).toLocaleDateString('es-ES');

/** Próximos estrenos: búsqueda, alta, edición, borrado y exportación */
@Component({
  selector: 'app-admin-coming-soon',
  templateUrl: './admin-coming-soon.html',
  styleUrls: ['../catalog/catalog.css', './admin-coming-soon.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ConfirmDelete, FormsModule, ImageFallback, Pagination, ReleaseForm, StatCards]
})
export class AdminComingSoon {
  private readonly comingSoonApi = inject(ComingSoonApi);
  private readonly session = inject(AuthSession);
  private readonly toaster = inject(Toaster);
  private readonly router = inject(Router);

  protected readonly releases = signal<ComingSoonMovie[]>([]);
  protected readonly loading = signal(true);
  protected readonly busy = signal(false);
  /** Formulario abierto; sin él se ve la lista */
  protected readonly draft = signal<ReleaseDraft | null>(null);
  protected readonly deleting = signal<ComingSoonMovie | null>(null);

  protected readonly searchTerm = signal('');
  protected readonly genreFilter = signal('');
  protected readonly yearFilter = signal('');

  protected readonly genres = GENRES;
  protected readonly genreColor = genreColor;
  protected readonly yearOf = yearOf;
  protected readonly formatDay = formatDay;

  protected readonly years = computed(() =>
    [...new Set(this.releases().map((release) => yearOf(release.fechaEstreno)))].sort((a, b) => a - b)
  );

  protected readonly nextRelease = computed(() => {
    const today = new Date();
    const upcoming = this.releases()
      .filter((release) => dateOnly(release.fechaEstreno) >= today)
      .sort((a, b) => a.fechaEstreno.localeCompare(b.fechaEstreno));
    return upcoming[0]?.titulo ?? 'Ninguno';
  });

  protected readonly stats = computed<Stat[]>(() => {
    const releases = this.releases();
    const today = new Date();
    const inAMonth = new Date(today.getFullYear(), today.getMonth() + 1, today.getDate());
    const thisMonth = releases.filter((release) => {
      const date = dateOnly(release.fechaEstreno);
      return date >= today && date <= inAMonth;
    }).length;

    return [
      { label: 'Total Estrenos', value: releases.length, icon: 'fas fa-calendar-star', style: 'bg-primary text-white' },
      {
        label: 'Géneros Diferentes',
        value: new Set(releases.map((release) => release.genero)).size,
        icon: 'fas fa-tags',
        style: 'bg-success text-white'
      },
      { label: 'Próximo Mes', value: thisMonth, icon: 'fas fa-clock', style: 'bg-info text-white' },
      {
        label: 'Año Más Lejano',
        value: Math.max(0, ...this.years()),
        icon: 'fas fa-calendar',
        style: 'bg-warning text-dark'
      }
    ];
  });

  /** Los filtros puestos, escritos como salen en el PDF */
  protected readonly activeFilters = computed(() => {
    const filters: string[] = [];
    if (this.searchTerm()) filters.push(`Búsqueda: "${this.searchTerm()}"`);
    if (this.genreFilter()) filters.push(`Género: ${this.genreFilter()}`);
    if (this.yearFilter()) filters.push(`Año: ${this.yearFilter()}`);
    return filters;
  });

  private readonly filtered = computed(() => {
    const term = this.searchTerm().trim() ? this.searchTerm().toLowerCase() : '';
    const genre = this.genreFilter();
    const year = this.yearFilter();

    return this.releases().filter(
      (release) =>
        (!term ||
          [release.titulo, release.director, release.sinopsis].some((text) => text?.toLowerCase().includes(term))) &&
        (!genre || release.genero === genre) &&
        (!year || yearOf(release.fechaEstreno) === Number(year))
    );
  });

  protected readonly pager = paging(this.filtered);

  constructor() {
    this.load();
    inject(AdminRefresh)
      .requested.pipe(takeUntilDestroyed())
      .subscribe(() => this.load());
    inject(ActivatedRoute)
      .queryParams.pipe(takeUntilDestroyed())
      .subscribe((params) => {
        if (params['action'] === 'add') this.openForm(null);
      });
  }

  protected load(): void {
    this.loading.set(true);
    this.comingSoonApi.getAll().subscribe((releases) => {
      this.releases.set(releases);
      this.loading.set(false);

      if (releases.length > 0) {
        this.toaster.showSuccess(`${releases.length} próximos estrenos cargados`);
      } else {
        this.toaster.showInfo('No hay próximos estrenos programados');
      }
    });
  }

  protected openForm(release: ComingSoonMovie | null): void {
    this.draft.set({ release });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  protected view(release: ComingSoonMovie): void {
    this.router.navigate(['/coming-soon', release.id]);
  }

  protected clearFilters(): void {
    this.searchTerm.set('');
    this.genreFilter.set('');
    this.yearFilter.set('');
    this.pager.page.set(1);
    this.toaster.showInfo('Filtros limpiados');
  }

  protected save(release: ComingSoonMovie): void {
    const id = this.draft()?.release?.id;

    if (id) {
      this.send(this.comingSoonApi.update(id, release), 'Próximo estreno actualizado exitosamente', (error) =>
        rejectionReason(error, 'Error al actualizar el próximo estreno')
      );
    } else {
      this.send(this.comingSoonApi.create(release), 'Próximo estreno agregado exitosamente', (error) =>
        rejectionReason(error, 'Error al agregar el próximo estreno')
      );
    }
  }

  /** Deja el estreno listo para programar funciones y vender antes de la fecha */
  protected openPresale(release: ComingSoonMovie): void {
    this.send(
      this.comingSoonApi.openPresale(release.id!),
      `Pre-venta abierta: ya puedes programar funciones de «${release.titulo}» en Funciones`,
      (error) => rejectionReason(error, 'No se pudo abrir la pre-venta')
    );
  }

  protected remove(): void {
    const id = this.deleting()?.id;
    if (!id) return;

    this.send(
      this.comingSoonApi.delete(id),
      'Próximo estreno eliminado exitosamente',
      () => 'Error al eliminar el próximo estreno'
    );
  }

  private send(request: Observable<unknown>, done: string, explain: (error: unknown) => string): void {
    this.busy.set(true);
    request.subscribe({
      next: () => {
        this.busy.set(false);
        this.deleting.set(null);
        this.toaster.showSuccess(done);
        this.draft.set(null);
        this.load();
      },
      error: (error) => {
        console.error(error);
        this.busy.set(false);
        this.deleting.set(null);
        this.toaster.showError(explain(error));
      }
    });
  }

  protected exportList(): void {
    this.busy.set(true);
    this.toaster.showInfo('Generando exportación de próximos estrenos en PDF...');

    setTimeout(() => {
      try {
        const releases = this.filtered();
        saveListReport({
          theme: REPORT_THEME,
          title: 'EXPORTACIÓN DE PRÓXIMOS ESTRENOS',
          subtitle: `Lista de próximos estrenos - ${releases.length} estrenos`,
          author: this.session.user()?.nombre || 'Admin',
          filters: this.activeFilters(),
          columns: [
            { title: '#', width: 15, centered: true },
            { title: 'Título', width: 40 },
            { title: 'Director', width: 30 },
            { title: 'Género', width: 25 },
            { title: 'Fecha Estreno', width: 25, centered: true },
            { title: 'Estudio', width: 30 },
            { title: 'Duración', width: 20, centered: true }
          ],
          rows: releases.map((release, index) => [
            String(index + 1),
            shorten(release.titulo, 25),
            shorten(release.director, 20),
            release.genero,
            formatDay(release.fechaEstreno),
            release.estudio || 'N/A',
            release.duracion || 'N/A'
          ]),
          fileName: 'proximos-estrenos-export'
        });
        this.toaster.showSuccess('Exportación de próximos estrenos completada en PDF');
      } catch (error) {
        console.error('Error generando exportación:', error);
        this.toaster.showError('Error al generar la exportación PDF');
      }
      this.busy.set(false);
    }, 1000);
  }
}
