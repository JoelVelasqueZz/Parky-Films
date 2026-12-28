import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, of } from 'rxjs';
import { catchError, map } from 'rxjs/operators';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../../core/http/api-response';
import { Toaster } from '../../shared/toast/toaster';

export interface SystemMetrics {
  ordenesHoy: number;
  ingresosHoy: number;
  alertasPendientes: number;
  ultimaActualizacion: string;
}

export interface SystemAlert {
  id: number;
  tipo: string;
  mensaje: string;
  severidad: 'critica' | 'alta' | 'media' | 'baja';
  revisada: boolean;
  fechaCreacion: string;
  fechaRevision?: string;
}

export const NO_METRICS: SystemMetrics = {
  ordenesHoy: 0,
  ingresosHoy: 0,
  alertasPendientes: 0,
  ultimaActualizacion: ''
};

/** Métricas y alertas del sistema. Ante un fallo devuelve valores vacíos para no bloquear el panel */
@Injectable({ providedIn: 'root' })
export class SystemApi {
  private readonly http = inject(HttpClient);
  private readonly toaster = inject(Toaster);
  private readonly url = `${environment.apiUrl}/admin/system`;

  getMetrics(): Observable<SystemMetrics> {
    return this.http.get<ApiResponse<SystemMetrics>>(`${this.url}/metrics`).pipe(
      map(({ data }) => data),
      catchError((error) => {
        console.error('Error obteniendo métricas:', error);
        return of(NO_METRICS);
      })
    );
  }

  getAlerts(limit: number, reviewed?: boolean): Observable<SystemAlert[]> {
    const params: Record<string, string | number | boolean> = { page: 1, limit };
    if (reviewed !== undefined) params['revisada'] = reviewed;

    return this.http.get<ApiResponse<SystemAlert[]>>(`${this.url}/alerts`, { params }).pipe(
      map(({ data }) => data),
      catchError((error) => {
        console.error('Error obteniendo alertas:', error);
        this.toaster.showError('Error al cargar alertas del sistema');
        return of([]);
      })
    );
  }

  /** Devuelve cuántas alertas se marcaron */
  markAsReviewed(alertIds: number[]): Observable<number> {
    return this.http.post<ApiResponse<{ updatedCount: number }>>(`${this.url}/alerts/mark-reviewed`, { alertIds }).pipe(
      map(({ data }) => {
        this.toaster.showSuccess(`${data.updatedCount} alertas marcadas como revisadas`);
        return data.updatedCount;
      }),
      catchError((error) => {
        console.error('Error marcando alertas:', error);
        this.toaster.showError('Error al marcar alertas como revisadas');
        return of(0);
      })
    );
  }

  /** Comprueba los triggers de la base; solo avisa si la comprobación falla */
  testTriggers(): Observable<unknown> {
    return this.http.get(`${this.url}/test-triggers`).pipe(
      catchError((error) => {
        console.error('Error probando triggers:', error);
        this.toaster.showError('Error al probar triggers del sistema');
        return of(null);
      })
    );
  }
}
