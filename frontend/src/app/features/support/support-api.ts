import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';

import { environment } from '../../../environments/environment';
import { ApiResponse } from '../../core/http/api-response';

export const SUPPORT_REASONS = [
  { id: 'consulta', label: 'Una consulta' },
  { id: 'acceso', label: 'Saber qué datos tienen de mí' },
  { id: 'rectificacion', label: 'Corregir mis datos' },
  { id: 'eliminacion', label: 'Eliminar mis datos' },
  { id: 'otro', label: 'Otro motivo' }
];

export interface SupportRequest {
  nombre: string;
  correo: string;
  motivo: string;
  mensaje: string;
}

export interface SupportTicket extends SupportRequest {
  id: number;
  estado: 'pendiente' | 'atendida';
  respuesta: string | null;
  fechaCreacion: string;
  fechaAtencion: string | null;
}

export const reasonText = (id: string): string => SUPPORT_REASONS.find((reason) => reason.id === id)?.label ?? id;

@Injectable({ providedIn: 'root' })
export class SupportApi {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/support`;

  send(request: SupportRequest): Observable<unknown> {
    return this.http.post(this.url, request);
  }

  mine(): Observable<SupportTicket[]> {
    return this.http.get<ApiResponse<SupportTicket[]>>(`${this.url}/mine`).pipe(map((r) => r.data));
  }

  all(): Observable<SupportTicket[]> {
    return this.http.get<ApiResponse<SupportTicket[]>>(this.url).pipe(map((r) => r.data));
  }

  attend(id: number, respuesta: string): Observable<unknown> {
    return this.http.patch(`${this.url}/${id}`, { estado: 'atendida', respuesta });
  }
}
