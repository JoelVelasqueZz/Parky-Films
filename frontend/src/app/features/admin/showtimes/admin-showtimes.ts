import { ChangeDetectionStrategy, Component, computed, inject, input, OnInit, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

import { rejectionReason } from '../../../core/http/api-error';
import { Toaster } from '../../../shared/toast/toaster';
import {
  formatPrice,
  LANGUAGE_LABELS,
  formatShowtimeDate,
  isPastShowtime,
  Showtime,
  ShowtimeApi,
  ShowtimeData
} from '../../booking/showtime-api';
import { Movie, MovieApi } from '../../movies/movie-api';
import { ChangeKind, ShowtimeChange, ShowtimeChangeData } from './showtime-change/showtime-change';
import { ShowtimeForm } from './showtime-form/showtime-form';
import { Confirmer } from '../../../shared/confirm/confirmer';
import { shortDate } from '../../booking/ticket-store';
import { Stat, StatCards } from '../catalog/stat-cards/stat-cards';

/** Horarios de sala. Se usa en el panel (todas las películas) y en la ficha de una película */
@Component({
  selector: 'app-admin-showtimes',
  templateUrl: './admin-showtimes.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, StatCards, ShowtimeChange, ShowtimeForm]
})
export class AdminShowtimes implements OnInit {
  private readonly confirmer = inject(Confirmer);
  private readonly showtimeApi = inject(ShowtimeApi);
  private readonly movieApi = inject(MovieApi);
  private readonly toaster = inject(Toaster);

  /** Solo las funciones de esta película */
  readonly movieId = input<number | null>(null);
  readonly changed = output<void>();

  protected readonly movies = signal<Movie[]>([]);
  protected readonly showtimes = signal<Showtime[]>([]);
  protected readonly loading = signal(true);
  protected readonly submitting = signal(false);
  /** Formulario abierto: `showtime` es null al programar una nueva */
  protected readonly draft = signal<{ showtime: Showtime | null } | null>(null);
  /** La función que se está moviendo o cancelando */
  protected readonly change = signal<{ showtime: Showtime; kind: ChangeKind } | null>(null);
  protected readonly dateFilter = signal('');
  protected readonly roomFilter = signal('');

  protected readonly shortDate = shortDate;
  protected readonly formatDate = formatShowtimeDate;
  protected readonly formatPrice = formatPrice;
  protected readonly isPast = isPastShowtime;
  protected readonly languages = LANGUAGE_LABELS;

  protected readonly dates = computed(() => [...new Set(this.showtimes().map((showtime) => showtime.fecha))].sort());
  protected readonly usedRooms = computed(() => [...new Set(this.showtimes().map((showtime) => showtime.sala))].sort());

  /** Primero las que vienen, de la más cercana a la más lejana; después las finalizadas, la más reciente arriba */
  protected readonly filtered = computed(() => {
    const date = this.dateFilter();
    const room = this.roomFilter();
    const now = Date.now();
    const start = (showtime: Showtime) => new Date(`${showtime.fecha}T${showtime.hora}`).getTime();

    return this.showtimes()
      .filter((showtime) => (!date || showtime.fecha === date) && (!room || showtime.sala === room))
      .sort((a, b) => {
        const first = start(a);
        const second = start(b);
        if (first < now !== second < now) return first < now ? 1 : -1;
        return first < now ? second - first : first - second;
      });
  });

  protected readonly averageSeats = computed(() => {
    const showtimes = this.filtered();
    const seats = showtimes.reduce((sum, showtime) => sum + showtime.asientosDisponibles, 0);
    return showtimes.length ? Math.round(seats / showtimes.length) : 0;
  });

  protected readonly stats = computed<Stat[]>(() => [
    { label: 'Funciones', value: this.filtered().length },
    { label: 'Asientos libres en promedio', value: this.averageSeats() },
    { label: 'Salas en uso', value: this.usedRooms().length },
    { label: 'Películas', value: this.movies().length }
  ]);

  ngOnInit(): void {
    this.movieApi.getAll().subscribe((movies) => {
      this.movies.set(movies);
      this.loading.set(false);
      this.load();
    });
  }

  private load(): void {
    const movieId = this.movieId();
    const all = { includeStarted: true };
    const request = movieId ? this.showtimeApi.getByMovie(movieId, all) : this.showtimeApi.getAll(all);
    request.subscribe((showtimes) => this.showtimes.set(showtimes));
  }

  protected titleOf(movieId: number): string {
    return this.movies().find((movie) => movie.id === movieId)?.titulo || 'Película no encontrada';
  }

  protected clearFilters(): void {
    this.dateFilter.set('');
    this.roomFilter.set('');
  }

  protected openForm(showtime: Showtime | null): void {
    this.draft.set({ showtime });
  }

  protected save(data: ShowtimeData): void {
    const editing = this.draft()?.showtime;
    const request = editing ? this.showtimeApi.update(editing.id, data) : this.showtimeApi.create(data);
    const done = editing ? 'Función actualizada exitosamente' : 'Función creada exitosamente';
    const failed = editing ? 'Error al actualizar la función' : 'Error al crear la función';

    this.submitting.set(true);
    request.subscribe({
      next: () => {
        this.submitting.set(false);
        this.toaster.showSuccess(done);
        this.draft.set(null);
        this.reload();
      },
      error: (error) => {
        this.submitting.set(false);
        this.toaster.showError(rejectionReason(error, failed));
      }
    });
  }

  protected applyChange(data: ShowtimeChangeData): void {
    const current = this.change();
    if (!current) return;
    const { id } = current.showtime;
    const done = (message: string) => {
      this.submitting.set(false);
      this.change.set(null);
      this.toaster.showSuccess(message);
      this.reload();
    };
    const failed = (error: unknown) => {
      this.submitting.set(false);
      this.toaster.showError(rejectionReason(error, 'No se pudo cambiar la función'));
    };

    this.submitting.set(true);
    if (current.kind === 'cancel') {
      this.showtimeApi.cancel(id, data.motivo.trim()).subscribe({
        next: ({ compras, reembolsadas }) =>
          done(`Función cancelada. Compras reembolsadas: ${reembolsadas} de ${compras}.`),
        error: failed
      });
    } else {
      this.showtimeApi.reschedule(id, { ...data, motivo: data.motivo.trim() }).subscribe({
        next: ({ compras }) => done(`Función reprogramada. Compras avisadas: ${compras}.`),
        error: failed
      });
    }
  }

  protected async remove(showtime: Showtime): Promise<void> {
    const detail = `${showtime.pelicula?.titulo || 'Película'}, ${formatShowtimeDate(showtime.fecha)} a las ${showtime.hora} en ${showtime.sala}.`;
    if (!(await this.confirmer.confirm('¿Eliminar esta función?', 'Eliminar', detail))) return;

    this.showtimeApi.delete(showtime.id).subscribe({
      next: () => {
        this.toaster.showSuccess('Función eliminada exitosamente');
        this.reload();
      },
      // Con entradas vendidas, el servidor explica qué hacer
      error: (error) => this.toaster.showError(rejectionReason(error, 'Error al eliminar la función'))
    });
  }

  private reload(): void {
    this.load();
    this.changed.emit();
  }
}
