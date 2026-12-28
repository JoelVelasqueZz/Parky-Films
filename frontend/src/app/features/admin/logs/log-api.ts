import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';

import { environment } from '../../../../environments/environment';
import { ApiResponse } from '../../../core/http/api-response';

export interface ActivityLog {
  tipo: string;
  descripcion: string;
  fecha: string;
  icono: string;
  color: string;
}

export interface OrderLog {
  id: string;
  total: number;
  estado: string;
  nombreCliente: string;
  emailCliente: string;
  metodoPago: string;
  fechaCreacion: string;
  fechaActualizacion: string;
  colorEstado: string;
}

export interface UserLog {
  id: number;
  nombre: string;
  email: string;
  role: string;
  isActive: boolean;
  fechaRegistro: string;
  colorEstado: string;
}

export interface ErrorLog {
  id: number;
  tipo: string;
  mensaje: string;
  timestamp: string;
  nivel: string;
  modulo: string;
}

export interface SystemStats {
  usuariosActivos: number;
  ordenesHoy: number;
  ordenesPendientes: number;
  ingresosHoy: number;
  peliculasActivas: number;
  funcionesActivas: number;
}

@Injectable({ providedIn: 'root' })
export class LogApi {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/logs`;

  getRecentActivity(limit: number): Observable<ActivityLog[]> {
    return this.get<ActivityLog[]>(`activity?limit=${limit}`);
  }

  getOrderLogs(limit: number): Observable<OrderLog[]> {
    return this.get<OrderLog[]>(`orders?limit=${limit}`);
  }

  getUserLogs(limit: number): Observable<UserLog[]> {
    return this.get<UserLog[]>(`users?limit=${limit}`);
  }

  getErrorLogs(): Observable<ErrorLog[]> {
    return this.get<ErrorLog[]>('errors');
  }

  getSystemStats(): Observable<SystemStats> {
    return this.get<SystemStats>('stats');
  }

  private get<T>(path: string): Observable<T> {
    return this.http.get<ApiResponse<T>>(`${this.url}/${path}`).pipe(map(({ data }) => data));
  }
}
