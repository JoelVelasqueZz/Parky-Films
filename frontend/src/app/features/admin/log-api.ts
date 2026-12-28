import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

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

@Injectable({
  providedIn: 'root'
})
export class LogApi {
  private http = inject(HttpClient);

  private apiUrl = `${environment.apiUrl}/logs`;

  //   Obtener actividad reciente con mejor manejo de errores
  getRecentActivity(limit = 50, offset = 0): Observable<any> {
    const url = `${this.apiUrl}/activity?limit=${limit}&offset=${offset}`;

    return this.http.get(url);
  }

  //   Obtener logs de órdenes
  getOrderLogs(limit = 20): Observable<any> {
    const url = `${this.apiUrl}/orders?limit=${limit}`;

    return this.http.get(url);
  }

  //   Obtener logs de usuarios
  getUserLogs(limit = 20): Observable<any> {
    const url = `${this.apiUrl}/users?limit=${limit}`;

    return this.http.get(url);
  }

  //   Obtener logs de errores
  getErrorLogs(): Observable<any> {
    const url = `${this.apiUrl}/errors`;

    return this.http.get(url);
  }

  //   Obtener estadísticas del sistema
  getSystemStats(): Observable<any> {
    const url = `${this.apiUrl}/stats`;

    return this.http.get(url);
  }
}
