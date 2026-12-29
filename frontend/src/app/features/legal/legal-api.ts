import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';

import { environment } from '../../../environments/environment';
import { ApiResponse } from '../../core/http/api-response';

export interface LegalSection {
  id?: string;
  titulo: string;
  parrafos: string[];
}

export interface LegalDocument {
  titulo: string;
  secciones: LegalSection[];
}

export interface Legal {
  /** Al cambiar el texto cambia la versión y se vuelve a aceptar */
  version: string;
  /** El texto de la casilla de edad */
  edad: string;
  terminos: LegalDocument;
  privacidad: LegalDocument;
}

@Injectable({ providedIn: 'root' })
export class LegalApi {
  private readonly http = inject(HttpClient);

  get(): Observable<Legal> {
    return this.http.get<ApiResponse<Legal>>(`${environment.apiUrl}/legal`).pipe(map((r) => r.data));
  }
}
