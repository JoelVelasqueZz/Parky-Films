import { SlicePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';

import { ImageFallback } from '../../../shared/poster';
import { PosterTint } from '../../../shared/poster-tint';
import { Toaster } from '../../../shared/toast/toaster';
import { Movie, MovieApi } from '../../movies/movie-api';
import { HoldStore } from '../hold-store';
import {
  LANGUAGE_LABELS,
  Showtime,
  ShowtimeApi,
  formatPrice,
  formatShowtimeDate,
  isAdultsOnly,
  isPastShowtime
} from '../showtime-api';

@Component({
  selector: 'app-ticket-purchase',
  templateUrl: './ticket-purchase.html',
  styleUrl: './ticket-purchase.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, ImageFallback, PosterTint, SlicePipe]
})
export class TicketPurchase implements OnInit {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private movieApi = inject(MovieApi);
  private showtimeApi = inject(ShowtimeApi);
  private toaster = inject(Toaster);
  private holds = inject(HoldStore);

  protected readonly movieId = Number(this.route.snapshot.paramMap.get('id'));
  protected readonly movie = signal<Movie | null>(null);
  /** Solo las funciones que todavía no empezaron */
  protected readonly showtimes = signal<Showtime[]>([]);
  protected readonly selected = signal<Showtime | null>(null);
  protected readonly loading = signal(true);

  protected readonly days = computed(() => {
    const days = new Map<string, Showtime[]>();
    for (const showtime of this.showtimes()) {
      const date = showtime.fecha.substring(0, 10);
      days.set(date, [...(days.get(date) ?? []), showtime]);
    }
    return [...days.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, showtimes]) => ({ date, showtimes: showtimes.sort((x, y) => x.hora.localeCompare(y.hora)) }));
  });

  /** Ya hay asientos apartados de la función elegida */
  protected readonly held = computed(() => {
    const hold = this.holds.hold();
    return hold && hold.funcion.id === this.selected()?.id ? hold.asientos.length : 0;
  });

  private readonly catalog = toSignal(this.showtimeApi.getCatalog());

  /** Qué es cada formato de sala que tiene esta película */
  protected readonly formats = computed(() => {
    const used = new Set(this.showtimes().map((showtime) => showtime.formato));
    return this.catalog()?.formatos.filter((format) => used.has(format.id)) ?? [];
  });

  protected readonly rating = computed(() =>
    this.catalog()?.clasificaciones.find((item) => item.id === this.movie()?.clasificacion)
  );

  protected readonly adultsOnly = computed(() => isAdultsOnly(this.movie()?.clasificacion));
  protected readonly languages = LANGUAGE_LABELS;
  protected readonly formatPrice = formatPrice;
  protected readonly formatDate = formatShowtimeDate;

  ngOnInit(): void {
    if (!(this.movieId > 0)) {
      this.leave('ID de película inválido');
      return;
    }

    this.movieApi.getById(this.movieId).subscribe((movie) => {
      if (!movie) {
        this.leave('Película no encontrada');
        return;
      }
      this.movie.set(movie);
      this.loadShowtimes();
    });
  }

  protected select(showtime: Showtime): void {
    this.selected.set(showtime);

    // En pantallas estrechas el resumen queda debajo de todas las funciones: se lleva a la vista
    if (window.innerWidth <= 1000) {
      const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      setTimeout(() =>
        document.querySelector('.resumen')?.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: 'end' })
      );
    }
  }

  protected chooseSeats(showtime: Showtime): void {
    // Sin sesión, la ruta lleva al login y vuelve a esta misma función
    this.router.navigate(['/seat-selection', this.movieId, showtime.id]);
  }

  protected seatsLabel(seats: number): string {
    if (seats === 0) return 'Agotado';
    return seats <= 10 ? `Pocas entradas: ${seats}` : `${seats} disponibles`;
  }

  protected seatsClass(seats: number): string {
    if (seats === 0) return 'text-danger';
    return seats <= 10 ? 'text-warning' : 'text-success';
  }

  private loadShowtimes(): void {
    this.showtimeApi.getByMovie(this.movieId).subscribe((showtimes) => {
      this.showtimes.set(showtimes.filter((showtime) => !isPastShowtime(showtime)));
      this.loading.set(false);

      // Si llega con una hora elegida (?funcion=id), se deja marcada
      const requested = this.route.snapshot.queryParamMap.get('funcion');
      const match = this.showtimes().find((showtime) => String(showtime.id) === requested);
      if (match) this.select(match);

      if (this.showtimes().length === 0) this.toaster.showInfo('No hay funciones disponibles para esta película');
    });
  }

  private leave(reason: string): void {
    this.toaster.showError(reason);
    this.router.navigate(['/movies']);
  }
}
