import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, of } from 'rxjs';
import { catchError, map } from 'rxjs/operators';
import { Toaster } from '../../shared/toast/toaster';
import { environment } from '../../../environments/environment';

// ==================== INTERFACES ====================

export interface SystemMetrics {
  ordenes_hoy: number;
  ingresos_hoy: number;
  alertas_pendientes: number;
  ultima_actualizacion: string;
}

export interface SystemAlert {
  id: number;
  tipo: string;
  mensaje: string;
  severidad: 'critica' | 'alta' | 'media' | 'baja';
  revisada: boolean;
  fecha_creacion: string;
  fecha_revision?: string;
}

export interface AlertSummary {
  severidad: 'critica' | 'alta' | 'media' | 'baja';
  total: number;
  pendientes: number;
}

export interface TriggerTestResult {
  success: boolean;
  message: string;
  data: {
    funciones_activas: number;
    triggers_activos: number;
    metricas_funcionando: boolean;
    funciones: string[];
    triggers: string[];
  };
}

@Injectable({
  providedIn: 'root'
})
export class SystemApi {
  private readonly API_URL = environment.apiUrl;

  constructor(
    private http: HttpClient,
    private toastService: Toaster
  ) {}

  // ==================== MÉTRICAS DEL SISTEMA ====================

  /**
   * Obtener métricas del dashboard del sistema
   */
  getDashboardMetrics(): Observable<SystemMetrics> {
    return this.http.get<any>(`${this.API_URL}/admin/system/metrics`).pipe(
      map((response) => {
        if (response.success) {
          return response.data;
        }
        throw new Error('Error obteniendo métricas');
      }),
      catchError((error) => {
        console.error('Error obteniendo métricas:', error);
        return of({
          ordenes_hoy: 0,
          ingresos_hoy: 0,
          alertas_pendientes: 0,
          ultima_actualizacion: new Date().toISOString()
        });
      })
    );
  }

  // ==================== GESTIÓN DE ALERTAS ====================

  /**
   * Obtener alertas del sistema con paginación
   */
  getSystemAlerts(
    page: number = 1,
    limit: number = 20,
    severidad?: string,
    revisada?: boolean
  ): Observable<{ data: SystemAlert[]; pagination: any }> {
    let params: any = { page: page.toString(), limit: limit.toString() };

    if (severidad) params.severidad = severidad;
    if (revisada !== undefined) params.revisada = revisada.toString();

    return this.http.get<any>(`${this.API_URL}/admin/system/alerts`, { params }).pipe(
      map((response) => {
        if (response.success) {
          return {
            data: response.data,
            pagination: response.pagination
          };
        }
        throw new Error('Error obteniendo alertas');
      }),
      catchError((error) => {
        console.error('Error obteniendo alertas:', error);
        this.toastService.showError('Error al cargar alertas del sistema');
        return of({
          data: [],
          pagination: { page: 1, limit: 20, total: 0 }
        });
      })
    );
  }

  /**
   * Marcar alertas como revisadas
   */
  markAlertsAsReviewed(alertIds: number[]): Observable<{ updatedCount: number }> {
    const body = { alertIds };

    return this.http.post<any>(`${this.API_URL}/admin/system/alerts/mark-reviewed`, body).pipe(
      map((response) => {
        if (response.success) {
          this.toastService.showSuccess(response.message);
          return response.data;
        }
        throw new Error('Error marcando alertas');
      }),
      catchError((error) => {
        console.error('Error marcando alertas:', error);
        this.toastService.showError('Error al marcar alertas como revisadas');
        return of({ updatedCount: 0 });
      })
    );
  }

  /**
   * Obtener resumen de alertas por severidad
   */
  getAlertsSummary(): Observable<AlertSummary[]> {
    return this.http.get<any>(`${this.API_URL}/admin/system/alerts/summary`).pipe(
      map((response) => {
        if (response.success) {
          return response.data;
        }
        throw new Error('Error obteniendo resumen');
      }),
      catchError((error) => {
        console.error('Error obteniendo resumen de alertas:', error);
        return of([]);
      })
    );
  }

  // ==================== TESTING DE TRIGGERS ====================

  /**
   * Probar que los triggers del sistema funcionan
   */
  testTriggers(): Observable<TriggerTestResult> {
    return this.http.get<any>(`${this.API_URL}/admin/system/test-triggers`).pipe(
      map((response) => {
        if (response.success) {
          return response;
        }
        throw new Error('Error probando triggers');
      }),
      catchError((error) => {
        console.error('Error probando triggers:', error);
        this.toastService.showError('Error al probar triggers del sistema');
        return of({
          success: false,
          message: 'Error al probar triggers',
          data: {
            funciones_activas: 0,
            triggers_activos: 0,
            metricas_funcionando: false,
            funciones: [],
            triggers: []
          }
        });
      })
    );
  }

  /**
   * Formatear fecha para mostrar
   */
  formatDate(dateString: string): string {
    const date = new Date(dateString);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMins / 60);
    const diffDays = Math.floor(diffHours / 24);

    if (diffMins < 1) {
      return 'Hace un momento';
    } else if (diffMins < 60) {
      return `Hace ${diffMins} ${diffMins === 1 ? 'minuto' : 'minutos'}`;
    } else if (diffHours < 24) {
      return `Hace ${diffHours} ${diffHours === 1 ? 'hora' : 'horas'}`;
    } else if (diffDays < 7) {
      return `Hace ${diffDays} ${diffDays === 1 ? 'día' : 'días'}`;
    } else {
      return date.toLocaleDateString('es-ES');
    }
  }
}
