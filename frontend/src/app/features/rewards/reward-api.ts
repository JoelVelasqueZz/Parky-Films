import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable,of } from 'rxjs';
import { catchError,map } from 'rxjs/operators';
import { AuthService } from '../../core/auth/auth-session';
import { environment } from '../../../environments/environment';

// ==================== INTERFACES ====================
export interface Reward {
  id?: number;
  nombre: string;
  descripcion: string;
  categoria: 'peliculas' | 'bar' | 'especial' | 'descuentos';
  tipo: 'descuento' | 'producto' | 'paquete' | 'experiencia' | 'codigo' | 'bonus';
  puntos_requeridos: number;
  valor?: number;
  stock?: number | null;
  limite_por_usuario?: number;
  validez_dias?: number;
  imagen_url?: string;
  disponible: boolean;
  fecha_creacion?: string;
  fecha_actualizacion?: string;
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
  usuario_id: number;
  fecha_canje: string;
  fecha_vencimiento: string;
  usado: boolean;
  fecha_uso?: string;
}

export interface ApiResponse<T> {
  success: boolean;
  message?: string;
  data: T;
  pagination?: any;
}

@Injectable({
  providedIn: 'root'
})
export class RewardsService {
  //   URL fija y validada
  private readonly API_URL: string;

  constructor(
    private http: HttpClient,
    private authService: AuthService
  ) {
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

    return this.http.get<any>(this.API_URL).pipe(
      map(response => {
        //  MANEJO INTELIGENTE DE RESPUESTA
        let rewards: Reward[] = [];
        
        if (Array.isArray(response)) {
          rewards = response;
        } else if (response && response.data && Array.isArray(response.data)) {
          rewards = response.data;
        } else {
          console.warn('Formato de respuesta inesperado:', response);
          rewards = [];
        }
        
        //  PROCESAR CADA RECOMPENSA
        const processedRewards = rewards.map(reward => ({
          ...reward,
          // Normalizar tipos numéricos
          puntos_requeridos: Number(reward.puntos_requeridos) || 0,
          valor: Number(reward.valor) || 0,
          stock: reward.stock !== null ? Number(reward.stock) : null,
          limite_por_usuario: Number(reward.limite_por_usuario) || 1,
          validez_dias: Number(reward.validez_dias) || 30,
          disponible: Boolean(reward.disponible),
          //  MAPEAR IMAGEN
          imagen_url: reward.imagen_url !== null && reward.imagen_url !== undefined ? reward.imagen_url : undefined
        }));
        
        return processedRewards;
      }),
      catchError(error => {
        console.error('Error al obtener recompensas:', error);
        console.error('URL que falló:', this.API_URL);
        
        //  LOG DE DIAGNÓSTICO
        if (error.status === 0) {
          console.error('CONEXIÓN RECHAZADA - Verificar backend y CORS');
        }
        
        return of([]);
      })
    );
  }

  /**
   *   Obtener categorías
   */
  getCategories(): Observable<string[]> {
    const url = `${this.API_URL}/categories`;

    return this.http.get<any>(url).pipe(
      map(response => {
        //  MANEJO INTELIGENTE
        let categories: string[] = [];
        
        if (Array.isArray(response)) {
          categories = response;
        } else if (response && response.data && Array.isArray(response.data)) {
          categories = response.data;
        } else {
          categories = ['peliculas', 'bar', 'especial', 'descuentos'];
        }
        
        return categories;
      }),
      catchError(error => {
        console.error('Error al obtener categorías:', error);
        return of(['peliculas', 'bar', 'especial', 'descuentos']);
      })
    );
  }

  /**
   *   Obtener canjes del usuario
   */
  getUserRedemptions(incluirUsados: boolean = true): Observable<RedemptionCode[]> {
    const params = { incluir_usados: incluirUsados.toString() };
    const url = `${this.API_URL}/my/redemptions`;

    return this.http.get<any>(url, { params }).pipe(
      map(response => {
        //  MANEJO INTELIGENTE
        let redemptions: RedemptionCode[] = [];
        
        if (Array.isArray(response)) {
          redemptions = response;
        } else if (response && response.data && Array.isArray(response.data)) {
          redemptions = response.data;
        }
        
        return redemptions;
      }),
      catchError(error => {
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

    return this.http.post<any>(url, {}).pipe(
      map(response => {
        return {
          success: response.success || false,
          codigo: response.codigo || response.data?.codigo_canje || response.data?.codigo,
          message: response.message || (response.success ? 'Recompensa canjeada exitosamente' : 'Error al canjear recompensa')
        };
      }),
      catchError(error => {
        console.error('Error al canjear recompensa:', error);
        return of({
          success: false,
          message: error.error?.message || 'Error al canjear recompensa'
        });
      })
    );
  }

  /**
   * Marcar código como usado
   */
  markCodeAsUsed(codigo: string): Observable<{ success: boolean; message: string }> {
    
    return this.http.patch<ApiResponse<any>>(`${this.API_URL}/use/${codigo}`, {}).pipe(
      map(response => ({
        success: response.success,
        message: response.message || (response.success ? 'Código marcado como usado' : 'Error al usar código')
      })),
      catchError(error => {
        console.error('Error al marcar código como usado:', error);
        return of({
          success: false,
          message: error.error?.message || 'Error al usar código'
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
      map(response => response.success),
      catchError(error => {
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
      map(response => response.success),
      catchError(error => {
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
      map(response => response.success),
      catchError(error => {
        console.error('Error al eliminar recompensa:', error);
        return of(false);
      })
    );
  }

  getRewardsStats(): Observable<RewardsStats> {
    
    return this.http.get<ApiResponse<RewardsStats>>(`${this.API_URL}/admin/stats`).pipe(
      map(response => response.success ? response.data : this.getDefaultStats()),
      catchError(error => {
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