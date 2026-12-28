import { CurrencyPipe, SlicePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';

import { PosterTint } from '../../../shared/poster-tint';
import { Toaster } from '../../../shared/toast/toaster';
import { Movie, MovieApi } from '../../movies/movie-api';
import { CartStore } from '../cart-store';
import { Pricing } from '../pricing';
import { Seat, Showtime, ShowtimeApi, formatPrice, formatShowtimeDate } from '../showtime-api';

@Component({
  selector: 'app-seat-selection',
  templateUrl: './seat-selection.html',
  styleUrl: './seat-selection.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PosterTint, RouterLink, SlicePipe, CurrencyPipe]
})
export class SeatSelection implements OnInit {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private movieApi = inject(MovieApi);
  private showtimeApi = inject(ShowtimeApi);
  private cart = inject(CartStore);
  private toaster = inject(Toaster);
  private pricing = inject(Pricing);

  private readonly params = this.route.snapshot.paramMap;
  protected readonly movieId = Number(this.params.get('movieId'));
  private readonly showtimeId = this.params.get('funcionId') || '';
  protected readonly quantity = Number(this.params.get('cantidad')) || 1;

  protected readonly movie = signal<Movie | null>(null);
  protected readonly showtime = signal<Showtime | null>(null);
  private readonly seats = signal<Seat[]>([]);
  protected readonly loading = signal(true);

  /** En el orden en que se eligieron */
  protected readonly selected = signal<Seat[]>([]);

  protected readonly rows = computed(() =>
    [...new Set(this.seats().map((seat) => seat.fila))].sort().map((letter) => ({
      letter,
      seats: this.seats()
        .filter((seat) => seat.fila === letter)
        .sort((a, b) => a.numero - b.numero)
    }))
  );

  protected readonly total = computed(() => this.selected().reduce((total, seat) => total + seat.precio, 0));
  protected readonly vipCount = computed(() => this.selected().filter((seat) => seat.esVip).length);
  protected readonly remaining = computed(() => this.quantity - this.selected().length);
  /** Solo para mostrar: cada asiento ya trae su precio */
  protected readonly vipPrice = computed(() => this.pricing.vipPrice(this.showtime()?.precio ?? 0));

  protected readonly formatDate = formatShowtimeDate;

  ngOnInit(): void {
    if (!this.movieId || !this.showtimeId) {
      this.leave('Parámetros inválidos', ['/movies']);
      return;
    }

    this.movieApi.getById(this.movieId).subscribe((movie) => {
      if (!movie) {
        this.leave('Película no encontrada', ['/movies']);
        return;
      }
      this.movie.set(movie);
      this.loadShowtime();
    });
  }

  protected isSelected(seat: Seat): boolean {
    return this.selected().includes(seat);
  }

  protected isAvailable(seat: Seat): boolean {
    return !seat.estaOcupado && !seat.estaDeshabilitado && !this.isSelected(seat);
  }

  protected describe(seat: Seat): string {
    if (seat.estaDeshabilitado) return 'No disponible';
    if (seat.estaOcupado) return 'Ocupado';
    if (this.isSelected(seat)) return `Seleccionado - ${formatPrice(seat.precio)}`;
    return seat.esVip ? `VIP - ${formatPrice(seat.precio)}` : formatPrice(seat.precio);
  }

  protected toggle(seat: Seat): void {
    if (this.isSelected(seat)) {
      this.selected.update((seats) => seats.filter((other) => other !== seat));
    } else if (this.selected().length >= this.quantity) {
      this.toaster.showWarning(`Solo puedes seleccionar ${this.quantity} asiento(s)`);
    } else {
      this.selected.update((seats) => [...seats, seat]);
    }
  }

  protected clear(): void {
    this.selected.set([]);
    this.toaster.showInfo('Selección de asientos limpiada');
  }

  protected confirm(movie: Movie, showtime: Showtime): void {
    const seats = this.selected();
    const added = this.cart.addToCart({
      tipo: 'pelicula',
      pelicula: movie,
      // Con asientos VIP el precio por entrada es el promedio de los elegidos
      funcion: { ...showtime, precio: this.total() / seats.length },
      cantidad: seats.length,
      asientosSeleccionados: seats.map((seat) => seat.seatId),
      asientosInfo: seats.map(({ id, seatId, precio, esVip }) => ({ id, seatId, precio, esVip })),
      precioTotalReal: this.total()
    });

    if (!added) {
      this.toaster.showError('No se pudo agregar al carrito');
      return;
    }
    this.toaster.showSuccess(`¡${seats.length} asiento(s) agregado(s) al carrito!`);
    this.router.navigate(['/cart']);
  }

  private loadShowtime(): void {
    this.showtimeApi.getById(this.showtimeId).subscribe((showtime) => {
      if (!showtime) {
        this.leave('Función no encontrada', ['/ticket-purchase', this.movieId]);
        return;
      }
      this.showtime.set(showtime);
      this.showtimeApi.getSeats(this.showtimeId).subscribe((seats) => {
        if (seats) this.seats.set(seats);
        else this.toaster.showError('No se pudieron cargar los asientos');
        this.loading.set(false);
      });
    });
  }

  private leave(reason: string, commands: unknown[]): void {
    this.toaster.showError(reason);
    this.router.navigate(commands);
  }
}
