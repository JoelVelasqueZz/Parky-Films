import { Injectable, effect, inject, signal, untracked } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, of } from 'rxjs';
import { catchError, map } from 'rxjs/operators';
import { AuthSession } from '../../core/auth/auth-session';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../../core/http/api-response';

@Injectable({
  providedIn: 'root'
})
export class PointsApi {
  private http = inject(HttpClient);
  private authService = inject(AuthSession);

  private readonly API_URL = `${environment.apiUrl}/points`;
  private readonly balance = signal(0);

  /** Puntos del usuario según la última carga */
  readonly points = this.balance.asReadonly();

  constructor() {
    // Cada vez que cambia la sesión, o sus datos, se vuelve a consultar el saldo
    effect(() => {
      const user = this.authService.user();
      untracked(() => (user ? this.loadUserPoints() : this.balance.set(0)));
    });
  }

  /**
   * Obtener puntos actuales del usuario desde la API
   */
  getUserPoints(): Observable<UserPointsResponse> {
    if (!this.authService.isLoggedIn()) {
      return of({ puntosActuales: 0, totalGanados: 0, totalUsados: 0 });
    }

    return this.http.get<ApiResponse<UserPointsResponse>>(`${this.API_URL}`).pipe(
      map(({ data }) => {
        this.balance.set(data.puntosActuales);
        return data;
      }),
      catchError((error) => {
        console.error('Error al obtener puntos del usuario:', error);

        // Sin conexión, usar fallback legacy. Si la sesión terminó, ya no hay usuario
        if (this.authService.isLoggedIn()) {
          const puntosLegacy = this.points();
          return of({
            puntosActuales: puntosLegacy,
            totalGanados: puntosLegacy,
            totalUsados: 0
          });
        }

        return of({ puntosActuales: 0, totalGanados: 0, totalUsados: 0 });
      })
    );
  }

  /**
   * Obtener historial de transacciones de puntos
   */
  getPointsHistory(page = 1, limit = 20): Observable<PointsTransaction[]> {
    if (!this.authService.isLoggedIn()) {
      return of([]);
    }
    const params = { page: page.toString(), limit: limit.toString() };

    return this.http
      .get<ApiResponse<PointsTransaction[]>>(`${this.API_URL}/history`, {
        params
      })
      .pipe(
        map((response) => response.data),
        catchError((error) => {
          console.error('Error al obtener historial de puntos:', error);
          return of([]);
        })
      );
  }

  // ==================== PUNTOS DE BIENVENIDA ====================

  /**
   * Otorgar puntos de bienvenida
   */
  giveWelcomePoints(): Observable<boolean> {
    if (!this.authService.isLoggedIn()) {
      return of(false);
    }

    return this.http.post<ApiResponse<unknown>>(`${this.API_URL}/welcome`, {}).pipe(
      map(() => {
        this.loadUserPoints(); // Recargar puntos después de otorgar bienvenida
        return true;
      }),
      catchError((error) => {
        console.error('Error al otorgar puntos de bienvenida:', error);
        return of(false);
      })
    );
  }

  /**
   * Cargar puntos del usuario al inicializar
   */
  private loadUserPoints(): void {
    this.getUserPoints().subscribe({
      error: (error) => {
        console.error('Error cargando puntos:', error);
      }
    });
  }
}

// ==================== INTERFACES ====================

export interface UserPointsResponse {
  puntosActuales: number;
  totalGanados: number;
  totalUsados: number;
}

export interface PointsStats {
  puntosActuales: number;
  totalGanados: number;
  totalUsados: number;
  valorEnDolares: number;
  ultimaActividad: string | null;
}

export interface PointsTransaction {
  id: number;
  tipo: 'ganancia' | 'uso';
  puntos: number;
  concepto: string;
  puntosAnteriores: number;
  puntosNuevos: number;
  metadata?: any;
  fecha: string;
}
