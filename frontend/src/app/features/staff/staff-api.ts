import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';

import { environment } from '../../../environments/environment';
import { ApiResponse } from '../../core/http/api-response';

export type TicketResult = 'valida' | 'ya_usada' | 'temprano' | 'terminada' | 'cancelada' | 'falsa';

/** Lo que dice el servidor de una entrada. Nunca lleva datos de quien compró */
export interface TicketCheck {
  resultado: TicketResult;
  usadaEn?: string;
  personas?: number;
  tipos?: Record<string, number>;
  asientos?: string[];
  funcion?: {
    titulo: string;
    clasificacion: string | null;
    fecha: string;
    hora: string;
    sala: string;
    formato: string;
    idioma: string;
  };
}

export interface TodayShow {
  id: string;
  peliculaTitulo: string;
  clasificacion: string | null;
  fecha: string;
  hora: string;
  sala: string;
  formato: string;
  estado: 'programada' | 'cancelada';
  terminada: boolean;
  vendidas: number;
  ingresadas: number;
}

/** Lo que solo hace el personal del cine */
@Injectable({
  providedIn: 'root'
})
export class StaffApi {
  private readonly http = inject(HttpClient);
  private readonly url = environment.apiUrl;

  validate(codigo: string): Observable<TicketCheck> {
    return this.http
      .post<ApiResponse<TicketCheck>>(`${this.url}/tickets/validate`, { codigo })
      .pipe(map((r) => r.data));
  }

  getToday(): Observable<TodayShow[]> {
    return this.http.get<ApiResponse<TodayShow[]>>(`${this.url}/tickets/today`).pipe(map((r) => r.data));
  }

  redeem(codigo: string): Observable<unknown> {
    return this.http.patch(`${this.url}/rewards/use/${encodeURIComponent(codigo)}`, {});
  }
}
