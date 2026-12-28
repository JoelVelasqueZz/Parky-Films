import { SlicePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';

import { AuthSession } from '../../../core/auth/auth-session';
import { ImageFallback } from '../../../shared/poster';
import { PosterTint } from '../../../shared/poster-tint';
import { Toaster } from '../../../shared/toast/toaster';
import { Movie, MovieApi } from '../../movies/movie-api';
import { CartStore } from '../cart-store';
import { Showtime, ShowtimeApi, formatPrice, formatShowtimeDate, isPastShowtime } from '../showtime-api';

const MAX_TICKETS = 20;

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
  private cart = inject(CartStore);
  private toaster = inject(Toaster);
  private auth = inject(AuthSession);

  protected readonly movieId = Number(this.route.snapshot.paramMap.get('id'));
  protected readonly movie = signal<Movie | null>(null);
  /** Solo las funciones que todavía no empezaron */
  protected readonly showtimes = signal<Showtime[]>([]);
  protected readonly selected = signal<Showtime | null>(null);
  protected readonly quantity = signal(1);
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

  protected readonly inCart = computed(() =>
    this.cart
      .items()
      .find(
        (item) =>
          item.tipo === 'pelicula' && item.pelicula?.id === this.movie()?.id && item.funcion?.id === this.selected()?.id
      )
  );

  protected readonly total = computed(() => (this.selected()?.precio ?? 0) * this.quantity());
  protected readonly maxQuantity = computed(() => Math.min(MAX_TICKETS, this.selected()?.asientosDisponibles ?? 0));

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
    this.quantity.set(1);

    // En pantallas estrechas el resumen queda debajo de todas las funciones: se lleva a la vista
    if (window.innerWidth <= 1000) {
      const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      setTimeout(() =>
        document.querySelector('.resumen')?.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: 'end' })
      );
    }
  }

  protected addToCart(showtime: Showtime): void {
    if (!this.addTickets(showtime)) return;

    this.toaster.showSuccess(`${this.quantity()} entrada(s) agregada(s) al carrito`);
    setTimeout(() => {
      const goToCart = confirm(
        `Entradas agregadas al carrito.\n\n¿Qué deseas hacer?\n\n` +
          `OK = Ver carrito\n` +
          `Cancelar = Seguir comprando`
      );
      if (goToCart) this.router.navigate(['/cart']);
    }, 500);
  }

  protected buyNow(showtime: Showtime): void {
    if (!this.addTickets(showtime)) return;

    this.toaster.showSuccess('Entradas agregadas al carrito');
    this.router.navigate(['/checkout']);
  }

  protected chooseSeats(showtime: Showtime): void {
    if (this.requireSession()) {
      this.router.navigate(['/seat-selection', this.movieId, showtime.id, this.quantity()]);
    }
  }

  protected seatsLabel(seats: number): string {
    if (seats === 0) return 'Agotado';
    return seats <= 10 ? `Quedan ${seats}` : `${seats} disponibles`;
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

  private addTickets(showtime: Showtime): boolean {
    const movie = this.movie();
    if (!movie || !this.requireSession()) return false;

    const added = this.cart.addToCart({
      tipo: 'pelicula',
      pelicula: movie,
      funcion: showtime,
      cantidad: this.quantity()
    });
    if (!added) this.toaster.showError('No se pudo agregar al carrito');
    return added;
  }

  /** Sin sesión se avisa y se lleva a iniciarla */
  private requireSession(): boolean {
    if (this.auth.isLoggedIn()) return true;
    this.toaster.showWarning('Debes iniciar sesión para comprar entradas');
    this.router.navigate(['/login']);
    return false;
  }

  private leave(reason: string): void {
    this.toaster.showError(reason);
    this.router.navigate(['/movies']);
  }
}
