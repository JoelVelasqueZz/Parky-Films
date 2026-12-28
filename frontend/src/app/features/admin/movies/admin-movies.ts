import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Observable } from 'rxjs';

import { AuthSession } from '../../../core/auth/auth-session';
import { rejectionReason } from '../../../core/http/api-error';
import { ReportTheme, saveListReport, shorten } from '../../../shared/pdf-report';
import { Toaster } from '../../../shared/toast/toaster';
import { Movie, MovieApi } from '../../movies/movie-api';
import { AdminApi } from '../admin-api';
import { AdminRefresh } from '../admin-refresh';
import { ConfirmDelete } from '../catalog/confirm-delete/confirm-delete';
import { genreColor, GENRES } from '../catalog/genres';
import { Pagination } from '../catalog/pagination/pagination';
import { paging } from '../catalog/paging';
import { Stat, StatCards } from '../catalog/stat-cards/stat-cards';
import { MovieDraft, MovieForm } from './movie-form/movie-form';

const REPORT_THEME: ReportTheme = {
  color: [52, 152, 219],
  ink: [255, 255, 255],
  tableColor: [52, 152, 219],
  section: 'Gestión de Películas',
  footer: 'Películas'
};

/** Catálogo de películas: búsqueda, alta, edición, borrado y exportación */
@Component({
  selector: 'app-admin-movies',
  templateUrl: './admin-movies.html',
  styleUrls: ['../catalog/catalog.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ConfirmDelete, FormsModule, MovieForm, Pagination, StatCards]
})
export class AdminMovies {
  private readonly movieApi = inject(MovieApi);
  private readonly adminApi = inject(AdminApi);
  private readonly session = inject(AuthSession);
  private readonly toaster = inject(Toaster);
  private readonly router = inject(Router);

  private readonly movies = signal<Movie[]>([]);
  protected readonly loading = signal(true);
  protected readonly busy = signal(false);
  /** Formulario abierto; sin él se ve la lista */
  protected readonly draft = signal<MovieDraft | null>(null);
  protected readonly deleting = signal<Movie | null>(null);

  protected readonly searchTerm = signal('');
  protected readonly genreFilter = signal('');
  protected readonly yearFilter = signal('');
  protected readonly ratingFilter = signal('');

  protected readonly genres = GENRES;
  protected readonly genreColor = genreColor;

  protected readonly years = computed(() =>
    [...new Set(this.movies().map((movie) => movie.anio))].sort((a, b) => b - a)
  );

  protected readonly summary = computed(() => {
    const movies = this.movies();
    const ratings = movies.reduce((sum, movie) => sum + movie.rating, 0);
    return {
      total: movies.length,
      rating: movies.length ? Math.round((ratings / movies.length) * 10) / 10 : 0,
      genres: new Set(movies.map((movie) => movie.genero)).size,
      latestYear: Math.max(0, ...movies.map((movie) => movie.anio))
    };
  });

  protected readonly stats = computed<Stat[]>(() => {
    const { total, rating, genres, latestYear } = this.summary();
    return [
      { label: 'Total Películas', value: total, icon: 'fas fa-film', style: 'bg-primary text-white' },
      { label: 'Rating Promedio', value: rating, icon: 'fas fa-star', style: 'bg-success text-white' },
      { label: 'Géneros Diferentes', value: genres, icon: 'fas fa-tags', style: 'bg-info text-white' },
      { label: 'Año Más Reciente', value: latestYear, icon: 'fas fa-calendar', style: 'bg-warning text-dark' }
    ];
  });

  /** Los filtros puestos, escritos como salen en el PDF */
  protected readonly activeFilters = computed(() => {
    const filters: string[] = [];
    if (this.searchTerm()) filters.push(`Búsqueda: "${this.searchTerm()}"`);
    if (this.genreFilter()) filters.push(`Género: ${this.genreFilter()}`);
    if (this.yearFilter()) filters.push(`Año: ${this.yearFilter()}`);
    if (this.ratingFilter()) filters.push(`Rating: ≥${this.ratingFilter()}`);
    return filters;
  });

  private readonly filtered = computed(() => {
    const term = this.searchTerm().trim() ? this.searchTerm().toLowerCase() : '';
    const genre = this.genreFilter();
    const year = this.yearFilter();
    const rating = this.ratingFilter();

    return this.movies().filter(
      (movie) =>
        (!term || [movie.titulo, movie.director, movie.sinopsis].some((text) => text.toLowerCase().includes(term))) &&
        (!genre || movie.genero === genre) &&
        (!year || movie.anio === Number(year)) &&
        (!rating || movie.rating >= Number(rating))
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

  private load(): void {
    this.loading.set(true);
    this.movieApi.getAll().subscribe((movies) => {
      this.movies.set(movies);
      this.loading.set(false);

      if (movies.length > 0) {
        this.toaster.showSuccess(`${movies.length} películas cargadas desde el servidor`);
      } else {
        this.toaster.showInfo('No hay películas en el servidor');
      }
    });
  }

  protected openForm(movie: Movie | null): void {
    this.draft.set({ movie });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  protected view(movie: Movie): void {
    this.router.navigate(['/movie', movie.id]);
  }

  protected ratingColor(rating: number): string {
    if (rating >= 8) return 'bg-success';
    if (rating >= 7) return 'bg-warning';
    if (rating >= 6) return 'bg-info';
    return 'bg-secondary';
  }

  protected clearFilters(): void {
    this.searchTerm.set('');
    this.genreFilter.set('');
    this.yearFilter.set('');
    this.ratingFilter.set('');
    this.pager.page.set(1);
    this.toaster.showInfo('Filtros limpiados');
  }

  protected save(movie: Movie): void {
    const id = this.draft()?.movie?.id;

    if (id) {
      this.send(this.movieApi.update(id, movie), 'Película actualizada exitosamente', (error) =>
        rejectionReason(error, 'Error al actualizar la película')
      );
    } else {
      this.send(this.movieApi.create(movie), 'Película agregada exitosamente', (error) =>
        rejectionReason(error, 'Error al agregar la película')
      );
    }
  }

  protected remove(): void {
    const id = this.deleting()?.id;
    if (!id) return;

    this.send(this.movieApi.delete(id), 'Película eliminada exitosamente', () => 'Error al eliminar la película');
  }

  private send(request: Observable<unknown>, done: string, explain: (error: unknown) => string): void {
    this.busy.set(true);
    request.subscribe({
      next: () => {
        this.busy.set(false);
        this.deleting.set(null);
        this.adminApi.invalidateCache();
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
    this.toaster.showInfo('Generando exportación de películas en PDF...');

    setTimeout(() => {
      try {
        const movies = this.filtered();
        saveListReport({
          theme: REPORT_THEME,
          title: 'EXPORTACIÓN DE PELÍCULAS',
          subtitle: `Lista de películas del sistema - ${movies.length} películas`,
          author: this.session.user()?.nombre || 'Admin',
          filters: this.activeFilters(),
          columns: [
            { title: '#', width: 15, centered: true },
            { title: 'Título', width: 45 },
            { title: 'Director', width: 35 },
            { title: 'Género', width: 25 },
            { title: 'Año', width: 20, centered: true },
            { title: 'Rating', width: 20, centered: true },
            { title: 'Duración', width: 25, centered: true }
          ],
          rows: movies.map((movie, index) => [
            String(index + 1),
            shorten(movie.titulo, 25),
            shorten(movie.director, 20),
            movie.genero,
            String(movie.anio),
            movie.rating.toFixed(1),
            movie.duracion || 'N/A'
          ]),
          fileName: 'peliculas-export'
        });
        this.toaster.showSuccess('Exportación de películas completada en PDF');
      } catch (error) {
        console.error('Error generando exportación:', error);
        this.toaster.showError('Error al generar la exportación PDF');
      }
      this.busy.set(false);
    }, 1000);
  }
}
