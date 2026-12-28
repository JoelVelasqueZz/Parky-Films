import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, of } from 'rxjs';
import { catchError, map } from 'rxjs/operators';
import { AuthSession } from '../../core/auth/auth-session';
import { environment } from '../../../environments/environment';
import { errorMessage } from '../../core/http/api-error';
import { ApiResponse } from '../../core/http/api-response';

// ==================== INTERFACES ====================
export interface Reward {
  id?: number;
  nombre: string;
  descripcion: string;
  categoria: 'peliculas' | 'bar' | 'especial' | 'descuentos';
  tipo: 'descuento' | 'producto' | 'paquete' | 'experiencia' | 'codigo' | 'bonus';
  puntosRequeridos: number;
  valor?: number;
  stock?: number | null;
  limitePorUsuario?: number;
  validezDias?: number;
  imagenUrl?: string;
  disponible: boolean;
  fechaCreacion?: string;
  fechaActualizacion?: string;
}

export interface RewardsStats {
  totalRecompensas: number;
  recompensasActivas: number;
  totalCanjes: number;
  puntosCanjeados: number;
}

export interface RedemptionCode {
  id: number;
  codigo: string;
  recompensa: Reward;
  usuarioId: number;
  fechaCanje: string;
  fechaVencimiento: string;
  usado: boolean;
  fechaUso?: string;
}

@Injectable({
  providedIn: 'root'
})
export class RewardApi {
  private http = inject(HttpClient);
  private authService = inject(AuthSession);

  //   URL fija y validada
  private readonly API_URL: string;

  constructor() {
    //  CONSTRUCCIÓN SEGURA DE URL
    this.API_URL = this.buildApiUrl();
  }

  //  Construir URL de API
  private buildApiUrl(): string {
    if (!environment.apiUrl) {
      throw new Error('API URL no configurada en environment');
    }

    let baseUrl = environment.apiUrl.trim();
    if (baseUrl.endsWith('/')) {
      baseUrl = baseUrl.slice(0, -1);
    }

    return `${baseUrl}/rewards`;
  }

  // ==================== MÉTODOS PRINCIPALES ====================

  /**
   *   Obtener todas las recompensas
   */
  getAllRewards(): Observable<Reward[]> {
    return this.http.get<ApiResponse<Reward[]>>(this.API_URL).pipe(
      map(({ data }) =>
        data.map((reward) => ({
          ...reward,
          valor: reward.valor ?? 0,
          limitePorUsuario: reward.limitePorUsuario || 1,
          validezDias: reward.validezDias || 30,
          imagenUrl: reward.imagenUrl ?? undefined
        }))
      ),
      catchError((error) => {
        console.error('Error al obtener recompensas:', error);
        return of([]);
      })
    );
  }

  /**
   *   Obtener categorías
   */
  getCategories(): Observable<string[]> {
    const url = `${this.API_URL}/categories`;

    return this.http.get<ApiResponse<string[]>>(url).pipe(
      map((response) => response.data),
      catchError((error) => {
        console.error('Error al obtener categorías:', error);
        return of(['peliculas', 'bar', 'especial', 'descuentos']);
      })
    );
  }

  /**
   *   Obtener canjes del usuario
   */
  getUserRedemptions(incluirUsados = true): Observable<RedemptionCode[]> {
    const params = { incluirUsados: incluirUsados.toString() };
    const url = `${this.API_URL}/my/redemptions`;

    return this.http.get<ApiResponse<RedemptionCode[]>>(url, { params }).pipe(
      map((response) => response.data),
      catchError((error) => {
        console.error('Error al obtener canjes:', error);
        return of([]);
      })
    );
  }

  /**
   *   Canjear recompensa
   */
  redeemReward(rewardId: number): Observable<{ success: boolean; codigo?: string; message: string }> {
    const url = `${this.API_URL}/redeem/${rewardId}`;

    return this.http.post<ApiResponse<{ codigoCanje: string }>>(url, {}).pipe(
      map(({ data }) => ({ success: true, codigo: data.codigoCanje, message: '¡Recompensa canjeada exitosamente!' })),
      catchError((error) => {
        console.error('Error al canjear recompensa:', error);
        return of({
          success: false,
          message: errorMessage(error, 'Error al canjear recompensa')
        });
      })
    );
  }

  /**
   * Marcar código como usado
   */
  markCodeAsUsed(codigo: string): Observable<{ success: boolean; message: string }> {
    return this.http.patch<ApiResponse<any>>(`${this.API_URL}/use/${codigo}`, {}).pipe(
      map(() => ({ success: true, message: 'Código marcado como utilizado' })),
      catchError((error) => {
        console.error('Error al marcar código como usado:', error);
        return of({
          success: false,
          message: errorMessage(error, 'Error al usar código')
        });
      })
    );
  }

  // ==================== MÉTODOS DE ADMINISTRACIÓN ====================

  createReward(rewardData: Partial<Reward>): Observable<boolean> {
    if (!this.authService.isAdmin()) {
      console.error('Usuario no tiene permisos de administrador');
      return of(false);
    }

    return this.http.post<ApiResponse<any>>(this.API_URL, rewardData).pipe(
      map(() => true),
      catchError((error) => {
        console.error('Error al crear recompensa:', error);
        return of(false);
      })
    );
  }

  updateReward(id: number, rewardData: Partial<Reward>): Observable<boolean> {
    if (!this.authService.isAdmin()) {
      console.error('Usuario no tiene permisos de administrador');
      return of(false);
    }

    return this.http.put<ApiResponse<any>>(`${this.API_URL}/${id}`, rewardData).pipe(
      map(() => true),
      catchError((error) => {
        console.error('Error al actualizar recompensa:', error);
        return of(false);
      })
    );
  }

  deleteReward(id: number): Observable<boolean> {
    if (!this.authService.isAdmin()) {
      console.error('Usuario no tiene permisos de administrador');
      return of(false);
    }

    return this.http.delete<ApiResponse<any>>(`${this.API_URL}/${id}`).pipe(
      map(() => true),
      catchError((error) => {
        console.error('Error al eliminar recompensa:', error);
        return of(false);
      })
    );
  }

  getRewardsStats(): Observable<RewardsStats> {
    return this.http.get<ApiResponse<RewardsStats>>(`${this.API_URL}/admin/stats`).pipe(
      map((response) => response.data),
      catchError((error) => {
        console.error('Error al obtener estadísticas:', error);
        return of(this.getDefaultStats());
      })
    );
  }

  private getDefaultStats(): RewardsStats {
    return {
      totalRecompensas: 0,
      recompensasActivas: 0,
      totalCanjes: 0,
      puntosCanjeados: 0
    };
  }
}
