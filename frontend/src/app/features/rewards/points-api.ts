import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, BehaviorSubject, of } from 'rxjs';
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
  private userPointsSubject = new BehaviorSubject<number>(0);
  public userPoints$ = this.userPointsSubject.asObservable();

  constructor() {
    this.initializeService();
  }

  // ==================== INICIALIZACIÓN ====================

  private initializeService(): void {
    // Solo cargar puntos si el usuario está logueado
    if (this.authService.isLoggedIn()) {
      this.loadUserPoints();
    }

    // Suscribirse a cambios de autenticación
    this.authService.authStatus$.subscribe((isLoggedIn) => {
      if (isLoggedIn) {
        this.loadUserPoints();
      } else {
        this.userPointsSubject.next(0);
      }
    });
  }

  // ==================== MÉTODOS PRINCIPALES DE PUNTOS ====================

  /**
   * Obtener puntos actuales del usuario desde la API
   */
  getUserPoints(): Observable<UserPointsResponse> {
    if (!this.authService.isLoggedIn()) {
      return of({ puntosActuales: 0, totalGanados: 0, totalUsados: 0 });
    }

    return this.http.get<ApiResponse<UserPointsResponse>>(`${this.API_URL}`).pipe(
      map(({ data }) => {
        this.userPointsSubject.next(data.puntosActuales);
        return data;
      }),
      catchError((error) => {
        console.error('Error al obtener puntos del usuario:', error);

        // Sin conexión, usar fallback legacy. Si la sesión terminó, ya no hay usuario
        const currentUser = this.authService.getCurrentUser();
        if (currentUser) {
          const puntosLegacy = this.getCurrentPoints();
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

  /** Puntos del usuario según la última carga */
  getCurrentPoints(): number {
    return this.userPointsSubject.value;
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
