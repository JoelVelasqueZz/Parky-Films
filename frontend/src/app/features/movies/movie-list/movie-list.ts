import { DecimalPipe, NgTemplateOutlet, SlicePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';

import { AuthSession } from '../../../core/auth/auth-session';
import { daysUntil, today } from '../../../shared/dates';
import { Hop } from '../../../shared/motion';
import { ImageFallback, PosterTransition } from '../../../shared/poster';
import { PosterTint } from '../../../shared/poster-tint';
import { Toaster } from '../../../shared/toast/toaster';
import { FavoritesApi } from '../../account/favorites-api';
import { FILTER_NAMES, Showtime, ShowtimeApi, ShowtimeFilters, seatsNotice } from '../../booking/showtime-api';
import { Movie, MovieApi } from '../movie-api';

type Order = 'ninguno' | 'rating' | 'recientes' | 'alfabetico';

/** Géneros que aparecen aunque hoy no haya ninguna película suya */
const BASE_GENRES = [
  'Acción',
  'Aventura',
  'Romance',
  'Comedia',
  'Terror',
  'Fantasía',
  'Misterio',
  'Drama',
  'Ciencia Ficción'
];

const SORTERS: Record<Order, ((a: Movie, b: Movie) => number) | null> = {
  ninguno: null,
  rating: (a, b) => b.rating - a.rating,
  recientes: (a, b) => new Date(b.fechaEstreno).getTime() - new Date(a.fechaEstreno).getTime(),
  alfabetico: (a, b) => a.titulo.localeCompare(b.titulo, 'es', { sensitivity: 'base' })
};

const sameGenre = (movie: Movie, genre: string) => movie.genero?.toLowerCase() === genre.toLowerCase();

/** Ids de un conjunto, con o sin uno de ellos */
const toggled = (ids: ReadonlySet<number>, id: number, present: boolean) => {
  const next = new Set(ids);
  if (present) next.add(id);
  else next.delete(id);
  return next;
};

@Component({
  selector: 'app-movie-list',
  templateUrl: './movie-list.html',
  styleUrl: './movie-list.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PosterTint, PosterTransition, ImageFallback, NgTemplateOutlet, Hop, RouterLink, SlicePipe, DecimalPipe]
})
export class MovieList {
  private movieApi = inject(MovieApi);
  private showtimeApi = inject(ShowtimeApi);
  private favoritesApi = inject(FavoritesApi);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private toaster = inject(Toaster);
  protected readonly seatsNotice = seatsNotice;
  protected readonly auth = inject(AuthSession);

  private readonly all = signal<Movie[]>([]);
  protected readonly loading = signal(true);
  protected readonly genre = signal('todos');
  protected readonly order = signal<Order>('ninguno');
  private readonly favorites = signal<ReadonlySet<number>>(new Set());
  private readonly savingFavorites = signal<ReadonlySet<number>>(new Set());

  /** Filtros de función: viven en la dirección, así se conservan al recargar o compartir el enlace */
  protected readonly filters = signal<ShowtimeFilters>({});
  protected readonly catalog = toSignal(this.showtimeApi.getCatalog());
  protected readonly today = today();
  private requested: string | null = null;

  /** Próximas horas de cada película en su primer día con funciones */
  protected readonly schedules = signal<Record<number, { dia: string; horas: Showtime[] }>>({});

  protected readonly hasShowtimeFilters = computed(() => Object.values(this.filters()).some(Boolean));
  protected readonly hasFilters = computed(
    () => this.order() !== 'ninguno' || this.genre() !== 'todos' || this.hasShowtimeFilters()
  );

  protected readonly genres = computed(() => {
    if (this.loading()) return [];
    const present = this.all()
      .map((movie) => movie.genero)
      .filter(Boolean);
    return [...new Set([...present, ...BASE_GENRES])]
      .sort()
      .map((name) => ({ name, count: this.all().filter((movie) => sameGenre(movie, name)).length }));
  });

  protected readonly movies = computed(() => {
    const genre = this.genre();
    const movies = this.all().filter((movie) => genre === 'todos' || sameGenre(movie, genre));
    const sorter = SORTERS[this.order()];
    return sorter ? movies.sort(sorter) : movies;
  });

  /** Los estrenos de la semana se destacan arriba mientras no haya filtros */
  protected readonly newArrivals = computed(() => {
    if (this.hasFilters()) return [];
    return this.movies()
      .filter((movie) => movie.etiqueta === 'estreno')
      .slice(0, 2);
  });

  protected readonly rest = computed(() => this.movies().filter((movie) => !this.newArrivals().includes(movie)));

  constructor() {
    this.route.queryParams.pipe(takeUntilDestroyed()).subscribe((params) => {
      this.genre.set(params['genre'] ?? 'todos');
      const filters: ShowtimeFilters = {};
      for (const name of FILTER_NAMES) if (params[name]) filters[name] = params[name];
      // Cambiar solo el género no vuelve a pedir nada
      const wanted = JSON.stringify(filters);
      if (wanted === this.requested) return;
      this.requested = wanted;
      this.filters.set(filters);
      this.loadMovies(filters);
      this.loadSchedules(filters);
    });
  }

  private loadMovies(filters: ShowtimeFilters): void {
    this.movieApi.getAll(filters).subscribe((movies) => {
      this.all.set(movies);
      this.loading.set(false);
      this.loadFavorites(movies);
      if (movies.length === 0 && !this.hasShowtimeFilters()) this.toaster.showInfo('No hay películas disponibles');
    });
  }

  protected setFilter(name: keyof ShowtimeFilters | 'genre', value: string): void {
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { [name]: value && value !== 'todos' ? value : null },
      queryParamsHandling: 'merge'
    });
  }

  private loadSchedules(filters: ShowtimeFilters): void {
    this.showtimeApi.getAll({ filters }).subscribe({
      next: (showtimes) => {
        const now = Date.now();
        const schedules: Record<number, { dia: string; horas: Showtime[] }> = {};
        showtimes
          .filter((s) => s.activo !== false && new Date(`${s.fecha}T${s.hora}`).getTime() > now)
          .sort((a, b) => `${a.fecha}T${a.hora}`.localeCompare(`${b.fecha}T${b.hora}`))
          .forEach((s) => {
            const schedule = (schedules[s.peliculaId] ??= { dia: s.fecha, horas: [] });
            if (schedule.dia === s.fecha) schedule.horas.push(s);
          });
        this.schedules.set(schedules);
      },
      error: () => this.schedules.set({}) // la cartelera funciona igual sin horarios
    });
  }

  private loadFavorites(movies: Movie[]): void {
    const user = this.auth.user();
    if (!user) return;

    for (const movie of movies) {
      this.favoritesApi.isFavorite(user.id, movie.id!).subscribe({
        next: (favorite) => this.favorites.update((ids) => toggled(ids, movie.id!, favorite)),
        error: (error) => console.error('Error al verificar favorita:', error)
      });
    }
  }

  protected dayName(date: string): string {
    const days = daysUntil(date);
    if (days === 0) return 'Hoy';
    if (days === 1) return 'Mañana';
    const name = new Date(`${date}T12:00:00`).toLocaleDateString('es-EC', { weekday: 'long' });
    return name.charAt(0).toUpperCase() + name.slice(1);
  }

  protected clearFilters(): void {
    this.order.set('ninguno');
    this.router.navigate([], { relativeTo: this.route, queryParams: {} });
  }

  protected isFavorite(movie: Movie): boolean {
    return this.favorites().has(movie.id!);
  }

  protected isSaving(movie: Movie): boolean {
    return this.savingFavorites().has(movie.id!);
  }

  protected toggleFavorite(movie: Movie): void {
    const user = this.auth.user();
    if (!user) {
      this.toaster.showWarning('Debes iniciar sesión para agregar favoritas');
      this.router.navigate(['/login']);
      return;
    }

    const id = movie.id!;
    const remove = this.isFavorite(movie);
    const failure = remove ? 'Error al remover de favoritas' : 'Error al agregar a favoritas';
    const request = remove
      ? this.favoritesApi.remove(user.id, id)
      : this.favoritesApi.add(user.id, {
          peliculaId: id,
          titulo: movie.titulo,
          poster: movie.poster,
          genero: movie.genero,
          anio: movie.anio,
          rating: movie.rating,
          fechaAgregada: new Date().toISOString()
        });

    this.savingFavorites.update((ids) => toggled(ids, id, true));
    request.subscribe({
      next: (success) => {
        this.savingFavorites.update((ids) => toggled(ids, id, false));
        if (!success) {
          if (remove) this.toaster.showError(failure);
          else this.toaster.showWarning('La película ya está en favoritas');
          return;
        }
        this.favorites.update((ids) => toggled(ids, id, !remove));
        this.toaster.showSuccess(`"${movie.titulo}" ${remove ? 'removida de' : 'agregada a'} favoritas`);
      },
      error: (error) => {
        this.savingFavorites.update((ids) => toggled(ids, id, false));
        console.error(failure, error);
        this.toaster.showError(failure);
      }
    });
  }
}
