import { HttpClient } from '@angular/common/http';
import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { CanDeactivateFn } from '@angular/router';
import { Observable, catchError, firstValueFrom, map, of, tap } from 'rxjs';

import { environment } from '../../../environments/environment';
import { AuthSession } from '../../core/auth/auth-session';
import { ApiResponse } from '../../core/http/api-response';
import { Confirmer } from '../../shared/confirm/confirmer';
import { Toaster } from '../../shared/toast/toaster';
import { TicketType } from './tickets';

export interface HeldSeat {
  asientoId: number;
  asiento: string; // «C4»
  esVip: boolean;
  tipoEntrada: TicketType;
  precio: number;
}

export interface HeldShowtime {
  id: string;
  fecha: string;
  hora: string;
  sala: string;
  formato: string;
  precio: number;
  peliculaId: number;
  peliculaTitulo: string;
  peliculaPoster: string;
}

export interface Hold {
  id: string;
  estado: 'activa' | 'en_pago';
  vence: string;
  horaServidor: string;
  funcion: HeldShowtime;
  asientos: HeldSeat[];
}

const PURCHASE_PAGES = ['/seat-selection', '/bar', '/cart', '/checkout'];
const WARNING_SECONDS = 60;

/** La página forma parte de la compra: pasar de una a otra no suelta los asientos */
export const inPurchase = (url: string): boolean =>
  PURCHASE_PAGES.some((page) => url === page || url.startsWith(`${page}/`) || url.startsWith(`${page}?`));

/** Los asientos apartados mientras se compra. El tiempo lo marca el servidor */
@Injectable({ providedIn: 'root' })
export class HoldStore {
  private http = inject(HttpClient);
  private auth = inject(AuthSession);
  private toaster = inject(Toaster);
  private confirmer = inject(Confirmer);
  private readonly url = `${environment.apiUrl}/holds`;

  private readonly current = signal<Hold | null>(null);
  readonly hold = this.current.asReadonly();

  /** Ya se sabe si quedaba una reserva de antes */
  readonly ready = signal(false);

  /** Se está cobrando desde esta página */
  readonly paying = signal(false);
  /** Mientras se cobra, la reserva no vence: la conserva el servidor */
  readonly busy = computed(() => this.paying() || this.current()?.estado === 'en_pago');

  private readonly now = signal(Date.now());
  /** Lo que se adelanta o atrasa el reloj del equipo respecto al del servidor */
  private offset = 0;
  private timer?: ReturnType<typeof setInterval>;

  readonly secondsLeft = computed(() => {
    const hold = this.current();
    if (!hold) return 0;
    return Math.max(0, Math.ceil((new Date(hold.vence).getTime() - this.now() - this.offset) / 1000));
  });
  readonly timeLeft = computed(() => {
    const seconds = this.secondsLeft();
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  });

  constructor() {
    // Al entrar, se recupera la reserva que hubiera quedado; al salir de la cuenta, se olvida
    const userId = computed(() => this.auth.user()?.id);
    effect(() => {
      const loggedIn = userId() !== undefined;
      untracked(() => (loggedIn ? this.load().subscribe() : this.set(null)));
    });
  }

  /** La reserva vigente según el servidor. Si no responde, se queda la que había */
  load(): Observable<Hold | null> {
    return this.http.get<ApiResponse<Hold | null>>(`${this.url}/current`).pipe(
      map(({ data }) => data),
      tap((hold) => this.set(hold)),
      catchError((error) => {
        console.error('Error al consultar la reserva:', error);
        this.ready.set(true);
        return of(this.current());
      })
    );
  }

  /** Aparta todos los asientos o ninguno. El error llega a quien reserva */
  reserve(funcionId: string, asientos: { asientoId: number; tipoEntrada: TicketType }[]): Observable<Hold> {
    return this.http.post<ApiResponse<Hold>>(this.url, { funcionId, asientos }).pipe(
      map(({ data }) => data),
      tap((hold) => this.set(hold))
    );
  }

  /** Suelta los asientos. Si el servidor no responde, vencen solos */
  async release(): Promise<void> {
    const hold = this.current();
    if (!hold) return;
    this.set(null);
    await firstValueFrom(
      this.http.delete(`${this.url}/${hold.id}`).pipe(
        catchError((error) => {
          console.error('Error al soltar los asientos:', error);
          return of(null);
        })
      )
    );
  }

  /** La reserva ya no existe: se pagó o venció */
  forget(): void {
    this.set(null);
  }

  /** Pregunta antes de soltar los asientos. `false` si la persona prefiere quedarse */
  async confirmLeaving(action = 'salir de la compra'): Promise<boolean> {
    const hold = this.current();
    if (!hold || this.busy()) return true;

    const leave = await this.confirmer.ask({
      title: '¿Soltar tus asientos?',
      lines: [
        `Tienes apartado ${hold.asientos.map((seat) => seat.asiento).join(', ')} para «${hold.funcion.peliculaTitulo}».`,
        `Al ${action}, quedan libres para otras personas.`
      ],
      accept: 'Soltar y salir',
      reject: 'Seguir comprando'
    });
    if (leave) await this.release();
    return leave;
  }

  private set(hold: Hold | null): void {
    clearInterval(this.timer);
    if (hold) {
      this.offset = new Date(hold.horaServidor).getTime() - Date.now();
      this.timer = setInterval(() => this.tick(), 1000);
    }
    this.now.set(Date.now());
    this.current.set(hold);
    this.ready.set(true);
  }

  private tick(): void {
    const before = this.secondsLeft();
    this.now.set(Date.now());
    const after = this.secondsLeft();
    if (this.busy()) return;

    if (after === 0) {
      this.set(null);
      this.toaster.showWarning('El tiempo terminó y tus asientos quedaron libres.', 8000);
    } else if (before > WARNING_SECONDS && after <= WARNING_SECONDS) {
      this.toaster.showWarning('Queda 1 minuto para pagar tus asientos.');
    }
  }
}

/** Al salir de las páginas de la compra con asientos apartados, pregunta antes */
export const leavePurchase: CanDeactivateFn<unknown> = (_component, _route, _state, next) => {
  const holds = inject(HoldStore);
  // Sin sesión no hay nada que soltar aquí: la reserva se recupera al volver a entrar
  if (inPurchase(next.url) || !inject(AuthSession).isLoggedIn()) return true;
  return holds.confirmLeaving();
};
