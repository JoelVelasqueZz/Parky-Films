import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';

import { environment } from '../../../environments/environment';
import { ApiResponse } from '../../core/http/api-response';

export type DocumentType = 'cedula' | 'pasaporte' | 'ruc';

export const DOCUMENT_LABELS: Record<DocumentType, string> = {
  cedula: 'Cédula',
  pasaporte: 'Pasaporte',
  ruc: 'RUC'
};

export const CARD_BRANDS = ['Visa', 'Mastercard', 'American Express', 'Diners Club'];

export interface Billing {
  documentoTipo: DocumentType;
  documento: string;
  nombre: string;
  direccion?: string | null;
}

/** Una tarjeta de prueba guardada: solo lo que sirve para reconocerla */
export interface SavedCard {
  id: number;
  marca: string;
  ultimos4: string;
  mes: number;
  anio: number;
}

export interface Permissions {
  promociones: boolean;
  recomendaciones: boolean;
}

/** Lo que la persona dijo que le gusta: ordena «Elegidas para ti» en la web y en la app */
export interface Tastes {
  generos: string[];
  formato: string | null;
}

export interface ProfileData {
  apellido: string | null;
  telefono: string | null;
  documentoTipo: DocumentType | null;
  documento: string | null;
  fechaNacimiento: string | null;
}

export interface Account extends ProfileData {
  permisos: Permissions;
  preferencias: Tastes;
  tarjetas: SavedCard[];
  facturacion: Billing | null;
  /** Aceptó la versión vigente de los términos y declaró su edad */
  terminosAceptados: boolean;
  /** Lo que se borra y lo que queda al eliminar la cuenta */
  eliminacion: { borrado: string[]; queda: string[] };
}

export interface Level {
  nivel: string | null;
  visitas: number;
  siguiente: { nivel: string; faltan: number } | null;
  /** Puntos de cumpleaños recibidos este año */
  regalo: number | null;
  niveles: { id: string; nombre: string; desde: number; regalo: number }[];
}

/** La cuenta de quien inició la sesión */
@Injectable({ providedIn: 'root' })
export class AccountApi {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/account`;

  get(): Observable<Account> {
    return this.http.get<ApiResponse<Account>>(this.url).pipe(map((r) => r.data));
  }

  /** Al pedirlo en la semana del cumpleaños, el servidor entrega el regalo */
  level(): Observable<Level> {
    return this.http.get<ApiResponse<Level>>(`${this.url}/level`).pipe(map((r) => r.data));
  }

  update(changes: ProfileData): Observable<Account> {
    return this.http.put<ApiResponse<Account>>(this.url, changes).pipe(map((r) => r.data));
  }

  setPermissions(changes: Partial<Permissions>): Observable<Account> {
    return this.http.put<ApiResponse<Account>>(`${this.url}/preferences`, changes).pipe(map((r) => r.data));
  }

  setTastes(tastes: Tastes): Observable<Account> {
    return this.http.put<ApiResponse<Account>>(`${this.url}/preferences`, tastes).pipe(map((r) => r.data));
  }

  /** Sin datos, vuelve a «Consumidor final» */
  saveBilling(billing: Billing | null): Observable<unknown> {
    return this.http.put(`${this.url}/billing`, billing ?? {});
  }

  addCard(card: Omit<SavedCard, 'id'>): Observable<SavedCard> {
    return this.http.post<ApiResponse<SavedCard>>(`${this.url}/cards`, card).pipe(map((r) => r.data));
  }

  removeCard(id: number): Observable<unknown> {
    return this.http.delete(`${this.url}/cards/${id}`);
  }

  acceptTerms(version: string): Observable<unknown> {
    return this.http.post(`${this.url}/acceptances`, { version, aceptaTerminos: true, mayorDe15: true });
  }

  remove(confirmation: { password?: string; confirmacion?: string }): Observable<unknown> {
    return this.http.post(`${this.url}/delete`, confirmation);
  }
}
