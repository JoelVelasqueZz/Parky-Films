import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { toObservable } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { filter, switchMap, take } from 'rxjs';

import { apiError, errorMessage } from '../../../core/http/api-error';
import { PosterTint } from '../../../shared/poster-tint';
import { Toaster } from '../../../shared/toast/toaster';
import { HoldStore } from '../hold-store';
import { Pricing } from '../pricing';
import { PurchaseSteps } from '../purchase-steps/purchase-steps';
import {
  Seat,
  Showtime,
  ShowtimeApi,
  formatPrice,
  formatShowtimeDate,
  isAdultsOnly,
  isPastShowtime
} from '../showtime-api';
import { SHOW_ID_NOTICE, TICKET_TYPES, TicketType, ticketPrice } from '../tickets';

interface Choice {
  seat: Seat;
  type: TicketType;
}

@Component({
  selector: 'app-seat-selection',
  templateUrl: './seat-selection.html',
  styleUrl: './seat-selection.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PosterTint, PurchaseSteps, RouterLink, CurrencyPipe, FormsModule]
})
export class SeatSelection implements OnInit {
  private router = inject(Router);
  private showtimeApi = inject(ShowtimeApi);
  private toaster = inject(Toaster);
  private holds = inject(HoldStore);
  protected readonly rates = inject(Pricing).rates;

  private readonly params = inject(ActivatedRoute).snapshot.paramMap;
  protected readonly movieId = Number(this.params.get('movieId'));
  private readonly showtimeId = this.params.get('funcionId') || '';
  private readonly holdsReady = toObservable(this.holds.ready).pipe(filter(Boolean), take(1));

  protected readonly showtime = signal<Showtime | null>(null);
  private readonly seats = signal<Seat[]>([]);
  protected readonly loading = signal(true);
  protected readonly reserving = signal(false);

  /** En el orden en que se eligieron, cada uno con su tipo de entrada */
  protected readonly selected = signal<Choice[]>([]);

  protected readonly rows = computed(() =>
    [...new Set(this.seats().map((seat) => seat.fila))].sort().map((letter) => ({
      letter,
      seats: this.seats()
        .filter((seat) => seat.fila === letter)
        .sort((a, b) => a.numero - b.numero)
    }))
  );

  /** El último asiento por el que se pasó. El mapa es una sola parada del tabulador y por dentro se usan las flechas */
  protected readonly focused = signal<number | null>(null);
  protected readonly tabStop = computed(() => {
    const free = this.rows().flatMap((row) => row.seats.filter((seat) => this.isFree(seat)));
    return (free.find((seat) => seat.id === this.focused()) ?? free[0])?.id;
  });

  protected readonly maxSeats = computed(() => this.rates().compraMaxEntradas);
  protected readonly vipExtra = computed(() => Math.round((this.rates().precioVipMultiplicador - 1) * 100));
  protected readonly total = computed(() => this.selected().reduce((total, choice) => total + this.price(choice), 0));
  protected readonly reducedFare = computed(() => this.selected().some(({ type }) => type !== 'adulto'));

  protected readonly adultsOnly = computed(() => isAdultsOnly(this.showtime()?.clasificacion));
  protected readonly ticketTypes = computed(() =>
    TICKET_TYPES.filter((type) => type.id !== 'nino' || !this.adultsOnly())
  );
  protected readonly idNotice = SHOW_ID_NOTICE;
  protected readonly formatDate = formatShowtimeDate;

  ngOnInit(): void {
    this.showtimeApi.getById(this.showtimeId).subscribe((showtime) => {
      if (!showtime || showtime.peliculaId !== this.movieId) {
        this.leave('Función no encontrada');
      } else if (isPastShowtime(showtime)) {
        this.leave('Esta función ya empezó. Elige otra');
      } else {
        this.showtime.set(showtime);
        this.loadSeats();
      }
    });
  }

  protected isSelected(seat: Seat): boolean {
    return this.selected().some((choice) => choice.seat.id === seat.id);
  }

  protected isTaken(seat: Seat): boolean {
    return seat.estaOcupado || seat.estaReservado;
  }

  /** Se puede elegir o ya lo eligió esta persona */
  protected isFree(seat: Seat): boolean {
    return !this.isTaken(seat) && !seat.estaDeshabilitado;
  }

  protected isAvailable(seat: Seat): boolean {
    return this.isFree(seat) && !this.isSelected(seat);
  }

  protected describe(seat: Seat): string {
    if (seat.estaDeshabilitado) return 'No disponible';
    if (seat.estaOcupado) return 'Ocupado';
    if (seat.estaReservado) return 'Otra persona lo está comprando';
    if (this.isSelected(seat)) return `Seleccionado - ${formatPrice(seat.precio)}`;
    return seat.esVip ? `VIP - ${formatPrice(seat.precio)}` : formatPrice(seat.precio);
  }

  /** Lo que costará la entrada; el servidor lo confirma al reservar */
  protected price({ seat, type }: Choice): number {
    return ticketPrice(seat.precio, type, this.rates());
  }

  protected toggle(seat: Seat): void {
    if (this.isSelected(seat)) {
      this.selected.update((choices) => choices.filter((choice) => choice.seat.id !== seat.id));
    } else if (this.selected().length >= this.maxSeats()) {
      this.toaster.showWarning(`Puedes elegir hasta ${this.maxSeats()} asientos por compra`);
    } else {
      this.selected.update((choices) => [...choices, { seat, type: 'adulto' }]);
    }
  }

  /** Flechas, Inicio y Fin. Los asientos ocupados se saltan */
  protected move(event: KeyboardEvent): void {
    const rows = this.rows().map((row) => row.seats);
    const y = rows.findIndex((row) => row.some((seat) => seat.id === this.tabStop()));
    if (y < 0) return;
    const x = rows[y].findIndex((seat) => seat.id === this.tabStop());
    const free = (seats: Seat[]) => seats.find((seat) => this.isFree(seat));
    const nearest = (row: Seat[]) => free([...row].sort((a, b) => distance(row, a, x) - distance(row, b, x)));
    const distance = (row: Seat[], seat: Seat, column: number) => Math.abs(row.indexOf(seat) - column);

    let target: Seat | undefined;
    if (event.key === 'ArrowRight') target = free(rows[y].slice(x + 1));
    else if (event.key === 'ArrowLeft') target = free(rows[y].slice(0, x).reverse());
    else if (event.key === 'Home') target = free(rows[y]);
    else if (event.key === 'End') target = free([...rows[y]].reverse());
    else if (event.key === 'ArrowDown')
      target = rows
        .slice(y + 1)
        .map(nearest)
        .find(Boolean);
    else if (event.key === 'ArrowUp') target = rows.slice(0, y).reverse().map(nearest).find(Boolean);
    else return;

    event.preventDefault();
    if (target) document.getElementById(`asiento-${target.id}`)?.focus();
  }

  protected setType(seat: Seat, type: TicketType): void {
    this.selected.update((choices) => choices.map((choice) => (choice.seat.id === seat.id ? { seat, type } : choice)));
  }

  protected clear(): void {
    this.selected.set([]);
  }

  protected reserve(): void {
    this.reserving.set(true);
    const seats = this.selected().map(({ seat, type }) => ({ asientoId: seat.id, tipoEntrada: type }));
    this.holds.reserve(this.showtimeId, seats).subscribe({
      next: () => this.router.navigate(['/cart']),
      error: (error) => {
        this.reserving.set(false);
        this.toaster.showError(errorMessage(error, 'No se pudieron reservar los asientos. Inténtalo otra vez.'));
        // Alguien se adelantó: se actualiza el mapa y se conservan los que siguen libres
        if (apiError(error).code === 'SEATS_TAKEN') this.loadSeats();
      }
    });
  }

  private loadSeats(): void {
    // Si ya hay asientos apartados de esta función, se parte de ellos
    this.holdsReady.pipe(switchMap(() => this.showtimeApi.getSeats(this.showtimeId))).subscribe((seats) => {
      const firstLoad = this.loading();
      this.loading.set(false);
      if (!seats) {
        this.toaster.showError('No se pudieron cargar los asientos');
        return;
      }
      this.seats.set(seats);

      const hold = this.holds.hold();
      const previous =
        firstLoad && hold?.funcion.id === this.showtimeId
          ? hold.asientos.map((seat) => ({ id: seat.asientoId, type: seat.tipoEntrada }))
          : this.selected().map(({ seat, type }) => ({ id: seat.id, type }));
      this.selected.set(
        previous.flatMap(({ id, type }) => {
          const seat = seats.find((other) => other.id === id);
          return seat && this.isFree(seat) ? [{ seat, type }] : [];
        })
      );
    });
  }

  private leave(reason: string): void {
    this.toaster.showError(reason);
    this.router.navigate(this.movieId > 0 ? ['/ticket-purchase', this.movieId] : ['/movies']);
  }
}
