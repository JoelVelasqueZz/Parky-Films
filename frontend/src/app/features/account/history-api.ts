import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, of } from 'rxjs';
import { catchError, map } from 'rxjs/operators';

import { environment } from '../../../environments/environment';
import { ApiResponse } from '../../core/http/api-response';
import { HistoryItem, UserStats, addLocalHistory, localStats } from './local-library';

export type { HistoryItem, UserStats };

export interface HistoryOptions {
  limit?: number;
  offset?: number;
  tipoAccion?: HistoryItem['tipoAccion'];
  fechaDesde?: string;
  fechaHasta?: string;
}

interface ApiStats {
  totalVistas: number;
  generoMasVisto: string;
  ultimaActividad: string | null;
}

/** Películas vistas y compradas */
@Injectable({ providedIn: 'root' })
export class HistoryApi {
  private http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/history`;

  getMine(options: HistoryOptions = {}): Observable<HistoryItem[]> {
    return this.list(this.url, options);
  }

  /** El de otra persona (solo administradores) */
  getByUser(userId: number, options: HistoryOptions = {}): Observable<HistoryItem[]> {
    return this.list(`${this.url}/${userId}`, options);
  }

  /** Si la API no responde, se guarda en el navegador. «Ya estaba anotada» cuenta como éxito */
  add(userId: number, entry: HistoryItem): Observable<boolean> {
    const body = { peliculaId: entry.peliculaId, tipoAccion: entry.tipoAccion };
    return this.http.post(this.url, body).pipe(
      map(() => true),
      catchError((error: HttpErrorResponse) => {
        if (error.status === 409) return of(true);
        console.error('Error al agregar al historial:', error);
        return of(addLocalHistory(userId, entry));
      })
    );
  }

  recordPurchase(peliculaId: number): Observable<unknown> {
    return this.http.post(this.url, { peliculaId, tipoAccion: 'comprada' });
  }

  clear(): Observable<boolean> {
    return this.http.delete(`${this.url}/clear`).pipe(
      map(() => true),
      catchError((error) => {
        console.error('Error al limpiar historial:', error);
        return of(false);
      })
    );
  }

  /** Si la API no responde, las calcula con lo guardado en el navegador */
  getStats(userId: number): Observable<UserStats> {
    return this.http.get<ApiResponse<ApiStats>>(`${this.url}/stats`).pipe(
      map(({ data }) => ({
        totalVistas: data.totalVistas || 0,
        generoFavorito: data.generoMasVisto || 'Ninguno',
        ultimaActividad: data.ultimaActividad || null
      })),
      catchError((error) => {
        console.error('Error al obtener estadísticas de historial:', error);
        return of(localStats(userId));
      })
    );
  }

  /** Si falla, una lista vacía */
  private list(url: string, options: HistoryOptions): Observable<HistoryItem[]> {
    let params = new HttpParams();
    for (const [name, value] of Object.entries(options)) {
      if (value) params = params.set(name, value);
    }
    return this.http.get<ApiResponse<HistoryItem[]>>(url, { params }).pipe(
      map(({ data }) => data),
      catchError((error) => {
        console.error('Error al obtener historial:', error);
        return of([]);
      })
    );
  }
}
