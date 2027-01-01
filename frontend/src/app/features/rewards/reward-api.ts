import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, of } from 'rxjs';
import { catchError, map } from 'rxjs/operators';
import { AuthSession } from '../../core/auth/auth-session';
import { environment } from '../../../environments/environment';
import { errorMessage } from '../../core/http/api-error';
import { ApiResponse } from '../../core/http/api-response';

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
  /** Solo mientras se puede usar */
  codigoQr?: string | null;
}

export const isSoldOut = ({ stock }: Reward): boolean => stock != null && stock <= 0;

@Injectable({
  providedIn: 'root'
})
export class RewardApi {
  private http = inject(HttpClient);
  private authService = inject(AuthSession);

  private readonly url = `${environment.apiUrl}/rewards`;

  /** Obtener todas las recompensas */
  getAllRewards(): Observable<Reward[]> {
    return this.http.get<ApiResponse<Reward[]>>(this.url).pipe(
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

  /** Obtener categorías */
  getCategories(): Observable<string[]> {
    const url = `${this.url}/categories`;

    return this.http.get<ApiResponse<string[]>>(url).pipe(
      map((response) => response.data),
      catchError((error) => {
        console.error('Error al obtener categorías:', error);
        return of(['peliculas', 'bar', 'especial', 'descuentos']);
      })
    );
  }

  /** Obtener canjes del usuario */
  getUserRedemptions(incluirUsados = true): Observable<RedemptionCode[]> {
    const params = { incluirUsados: incluirUsados.toString() };
    const url = `${this.url}/my/redemptions`;

    return this.http.get<ApiResponse<RedemptionCode[]>>(url, { params }).pipe(
      map((response) => response.data),
      catchError((error) => {
        console.error('Error al obtener canjes:', error);
        return of([]);
      })
    );
  }

  /** Canjear recompensa */
  redeemReward(rewardId: number): Observable<{ success: boolean; codigo?: string; message: string }> {
    const url = `${this.url}/redeem/${rewardId}`;

    return this.http.post<ApiResponse<{ codigoCanje: string }>>(url, {}).pipe(
      map(({ data }) => ({ success: true, codigo: data.codigoCanje, message: 'Canje listo' })),
      catchError((error) => {
        console.error('Error al canjear recompensa:', error);
        return of({
          success: false,
          message: errorMessage(error, 'Error al canjear recompensa')
        });
      })
    );
  }

  /** Marcar código como usado */
  markCodeAsUsed(codigo: string): Observable<{ success: boolean; message: string }> {
    return this.http.patch<ApiResponse<unknown>>(`${this.url}/use/${codigo}`, {}).pipe(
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

  createReward(rewardData: Partial<Reward>): Observable<boolean> {
    if (!this.authService.isAdmin()) {
      console.error('Usuario no tiene permisos de administrador');
      return of(false);
    }

    return this.http.post<ApiResponse<unknown>>(this.url, rewardData).pipe(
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

    return this.http.put<ApiResponse<unknown>>(`${this.url}/${id}`, rewardData).pipe(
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

    return this.http.delete<ApiResponse<unknown>>(`${this.url}/${id}`).pipe(
      map(() => true),
      catchError((error) => {
        console.error('Error al eliminar recompensa:', error);
        return of(false);
      })
    );
  }

  getRewardsStats(): Observable<RewardsStats> {
    return this.http.get<ApiResponse<RewardsStats>>(`${this.url}/admin/stats`).pipe(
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
