import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';

import { environment } from '../../../environments/environment';
import { ApiResponse } from '../../core/http/api-response';

/** Recuperación de la contraseña con el enlace que llega por correo */
@Injectable({ providedIn: 'root' })
export class PasswordResetApi {
  private http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/auth`;

  requestReset(email: string): Observable<unknown> {
    return this.http.post(`${this.url}/forgot-password`, { email });
  }

  /** La cuenta a la que pertenece el enlace, si sigue vigente */
  validateToken(token: string): Observable<{ email: string; nombre: string }> {
    return this.http
      .get<ApiResponse<{ email: string; nombre: string }>>(`${this.url}/validate-reset-token/${token}`)
      .pipe(map(({ data }) => data));
  }

  reset(token: string, newPassword: string, confirmPassword: string): Observable<unknown> {
    return this.http.post(`${this.url}/reset-password`, { token, newPassword, confirmPassword });
  }
}
