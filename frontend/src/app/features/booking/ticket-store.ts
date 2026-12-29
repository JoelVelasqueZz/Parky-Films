import { HttpClient } from '@angular/common/http';
import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { Observable, catchError, map, of, tap } from 'rxjs';

import { environment } from '../../../environments/environment';
import { AuthSession } from '../../core/auth/auth-session';
import { ApiResponse } from '../../core/http/api-response';
import { dateOnly, daysUntil } from '../../shared/dates';

/** Una compra con entradas para una función que no ha terminado */
export interface UpcomingTicket {
  ordenId: string;
  codigoEntrada: string;
  codigoQr: string;
  peliculaTitulo: string;
  fecha: string;
  hora: string;
  sala: string;
  asientos: string[];
  /** Según el reloj del servidor. Negativo si la función ya empezó */
  segundosParaEmpezar: number;
  /** Cuándo se usó en la puerta */
  usadaEn?: string | null;
}

const TICK = 30_000;

/** Las próximas entradas de quien tiene la sesión: el boleto de la barra y «Tus entradas» */
@Injectable({ providedIn: 'root' })
export class TicketStore {
  private http = inject(HttpClient);
  private auth = inject(AuthSession);

  private readonly loaded = signal<{ at: number; tickets: UpcomingTicket[] }>({ at: 0, tickets: [] });
  private readonly now = signal(Date.now());
  readonly tickets = computed(() => this.loaded().tickets);
  readonly next = computed<UpcomingTicket | undefined>(() => this.tickets()[0]);
  readonly state = signal<'loading' | 'ready' | 'error'>('loading');

  private timer?: ReturnType<typeof setInterval>;

  constructor() {
    const userId = computed(() => this.auth.user()?.id);
    effect(() => {
      const loggedIn = userId() !== undefined;
      untracked(() => (loggedIn ? this.load().subscribe() : this.set([])));
    });
  }

  /** Se vuelve a llamar al comprar y al cancelar */
  load(): Observable<UpcomingTicket[]> {
    if (this.state() === 'error') this.state.set('loading');
    return this.http.get<ApiResponse<UpcomingTicket[]>>(`${environment.apiUrl}/orders/tickets`).pipe(
      map(({ data }) => data),
      tap((tickets) => {
        this.set(tickets);
        this.state.set('ready');
      }),
      catchError((error) => {
        console.error('Error al cargar las entradas:', error);
        this.state.set('error');
        return of(this.tickets());
      })
    );
  }

  /** «Comienza en 2 d 14 h 45 min» */
  countdown(ticket: UpcomingTicket): string {
    const minutes = Math.ceil((ticket.segundosParaEmpezar - (this.now() - this.loaded().at) / 1000) / 60);
    if (minutes <= 0) return 'La función ya empezó';
    const parts = [
      [Math.floor(minutes / 1440), 'd'],
      [Math.floor((minutes % 1440) / 60), 'h'],
      [minutes % 60, 'min']
    ].filter(([amount]) => amount);
    return `Comienza en ${parts.map((part) => part.join(' ')).join(' ')}`;
  }

  private set(tickets: UpcomingTicket[]): void {
    this.now.set(Date.now());
    this.loaded.set({ at: Date.now(), tickets });
    clearInterval(this.timer);
    if (tickets.length) this.timer = setInterval(() => this.now.set(Date.now()), TICK);
  }
}

const weekday = (date: string): string => {
  const day = dateOnly(date).toLocaleDateString('es-ES', { weekday: 'short' }).replace('.', '');
  return `${day.charAt(0).toUpperCase()}${day.slice(1)}.`;
};

/** «Hoy», «Mañana» o «Mié.» */
export const shortDay = (date: string): string => ({ 0: 'Hoy', 1: 'Mañana' })[daysUntil(date)] ?? weekday(date);

/** «Mié. 30 dic»; con `relative`, también «Hoy 30 dic» */
export const shortDate = (date: string, relative = true): string =>
  `${relative ? shortDay(date) : weekday(date)} ${dateOnly(date).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })}`;
