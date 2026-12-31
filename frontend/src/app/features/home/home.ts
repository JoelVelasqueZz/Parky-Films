import { DecimalPipe, SlicePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  computed,
  inject,
  linkedSignal,
  signal
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';

import { AuthSession } from '../../core/auth/auth-session';
import { RevealOnView } from '../../shared/motion';
import { ImageFallback, PosterTransition } from '../../shared/poster';
import { PosterTint } from '../../shared/poster-tint';
import { PromotionCard } from '../promotions/promotion-card/promotion-card';
import { Promotion, PromotionApi } from '../promotions/promotion-api';
import { Showtime, ShowtimeApi, seatsNotice } from '../booking/showtime-api';
import { ComingSoonApi, ComingSoonMovie } from '../movies/coming-soon-api';
import { Movie, MovieApi } from '../movies/movie-api';

const day = (showtime: Showtime) => showtime.fecha.substring(0, 10);
const startsAt = (showtime: Showtime) => new Date(`${day(showtime)}T${showtime.hora.substring(0, 5)}`).getTime();

/** Fecha local de hoy, o de dentro de `daysAhead` días, como `AAAA-MM-DD` */
const isoDay = (daysAhead = 0) => {
  const date = new Date();
  date.setDate(date.getDate() + daysAhead);
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${String(date.getDate()).padStart(2, '0')}`;
};

@Component({
  selector: 'app-home',
  templateUrl: './home.html',
  styleUrl: './home.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    PromotionCard,
    PosterTint,
    RouterLink,
    PosterTransition,
    ImageFallback,
    RevealOnView,
    SlicePipe,
    DecimalPipe
  ]
})
export class Home implements OnInit {
  private movieApi = inject(MovieApi);
  private showtimeApi = inject(ShowtimeApi);
  private comingSoonApi = inject(ComingSoonApi);
  private promotionApi = inject(PromotionApi);
  private destroyRef = inject(DestroyRef);
  protected readonly seatsNotice = seatsNotice;
  protected readonly auth = inject(AuthSession);

  protected readonly movies = signal<Movie[]>([]);
  private readonly showtimes = signal<Showtime[]>([]);
  protected readonly upcoming = signal<ComingSoonMovie[]>([]);
  protected readonly recommended = signal<Movie[]>([]);
  private readonly promotions = signal<Promotion[]>([]);
  /** Primero las que valen hoy */
  protected readonly offers = computed(() =>
    [...this.promotions()].sort((a, b) => Number(b.hoy) - Number(a.hoy)).slice(0, 3)
  );
  protected readonly loading = signal(true);
  protected readonly failed = signal(false);

  /** Abren el telón las que más funciones tienen: son las que el cine está empujando */
  protected readonly featured = computed(() => {
    const count = (movie: Movie) => this.showtimes().filter((s) => s.peliculaId === movie.id).length;
    return [...this.movies()].sort((a, b) => count(b) - count(a) || b.rating - a.rating).slice(0, 5);
  });

  protected readonly selected = linkedSignal(() => this.featured()[0] ?? null);

  /** Las horas del primer día con funciones de la película abierta */
  protected readonly selectedShowtimes = computed(() => {
    const movie = this.selected();
    const own = this.showtimes().filter((s) => s.peliculaId === movie?.id);
    return own.filter((s) => day(s) === day(own[0])).slice(0, 4);
  });

  protected readonly days = computed(() => [...new Set(this.showtimes().map(day))].slice(0, 7));

  /** De noche a hoy le quedan una o dos películas: se abre en el primer día con programa de verdad */
  protected readonly selectedDay = linkedSignal(() => {
    const variety = (date: string) =>
      new Set(
        this.showtimes()
          .filter((s) => day(s) === date)
          .map((s) => s.peliculaId)
      ).size;
    return this.days().find((date) => variety(date) >= 5) ?? this.days()[0] ?? '';
  });

  /** Cada película del día con sus horas. Sin funciones cargadas, la cartelera sola */
  protected readonly schedule = computed(() => {
    const date = this.selectedDay();
    if (!date)
      return this.movies()
        .slice(0, 10)
        .map((movie) => ({ movie, showtimes: [] as Showtime[] }));
    return this.movies()
      .map((movie) => ({
        movie,
        showtimes: this.showtimes().filter((s) => s.peliculaId === movie.id && day(s) === date)
      }))
      .filter((entry) => entry.showtimes.length)
      .sort((a, b) => b.showtimes.length - a.showtimes.length || b.movie.rating - a.movie.rating)
      .slice(0, 10);
  });

  protected readonly day = day;

  ngOnInit(): void {
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.failed.set(false);
    forkJoin({
      movies: this.movieApi.getAll(),
      showtimes: this.showtimeApi.getAll(),
      upcoming: this.comingSoonApi.getAll()
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ movies, showtimes, upcoming }) => {
          this.movies.set(movies);
          this.showtimes.set(
            showtimes
              .filter((s) => s.activo !== false && startsAt(s) > Date.now())
              .sort((a, b) => startsAt(a) - startsAt(b))
          );
          this.upcoming.set(upcoming.slice(0, 6));
          this.loading.set(false);
        },
        error: () => {
          this.failed.set(true);
          this.loading.set(false);
        }
      });

    // Si fallan, la portada sigue sin ellas
    this.promotionApi
      .getCurrent()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: (promotions) => this.promotions.set(promotions), error: () => this.promotions.set([]) });

    if (this.auth.isLoggedIn()) {
      this.movieApi
        .getRecommendations()
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe((movies) => this.recommended.set(movies.slice(0, 6)));
    }
  }

  /** «Hoy», «Mañana» o el día de la semana */
  protected dayName(date: string): string {
    if (date === isoDay()) return 'Hoy';
    if (date === isoDay(1)) return 'Mañana';
    const name = new Date(`${date}T12:00:00`).toLocaleDateString('es-EC', { weekday: 'long' });
    return name.charAt(0).toUpperCase() + name.slice(1);
  }

  protected shortDate(value: string): { dia: string; mes: string } {
    const date = new Date(`${(value || '').substring(0, 10)}T12:00:00`);
    if (isNaN(date.getTime())) return { dia: '', mes: 'Pronto' };
    return { dia: String(date.getDate()), mes: date.toLocaleDateString('es-EC', { month: 'short' }).replace('.', '') };
  }
}
