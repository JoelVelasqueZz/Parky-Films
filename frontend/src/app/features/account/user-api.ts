import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, of, throwError } from 'rxjs';
import { catchError, map } from 'rxjs/operators';

import { environment } from '../../../environments/environment';
import { User } from '../../core/auth/auth-session';
import { rejectionReason } from '../../core/http/api-error';
import { ApiResponse } from '../../core/http/api-response';

export interface UpdateProfileData {
  nombre?: string;
  email?: string;
  avatar?: string;
  passwordActual?: string;
}

export interface UpdateUserData extends UpdateProfileData {
  role?: 'admin' | 'cliente';
}

@Injectable({ providedIn: 'root' })
export class UserApi {
  private http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/users`;

  /** Todas las cuentas (solo administradores). Si falla, una lista vacía */
  getAll(): Observable<User[]> {
    return this.http.get<ApiResponse<User[]>>(this.url).pipe(
      map(({ data }) => data),
      catchError((error) => {
        console.error('Error al obtener usuarios:', error);
        return of([]);
      })
    );
  }

  /**
   * Actualiza una cuenta: la propia o, si es administrador, la de otra persona.
   * Si el servidor lo rechaza, el error lleva el motivo.
   */
  update(userId: number, changes: UpdateUserData): Observable<User> {
    return this.save(this.http.put<ApiResponse<User>>(`${this.url}/${userId}`, changes));
  }

  /** Activa o desactiva una cuenta (solo administradores). Desactivarla cierra sus sesiones y conserva sus datos */
  setStatus(userId: number, activo: boolean): Observable<User> {
    return this.save(this.http.patch<ApiResponse<User>>(`${this.url}/${userId}/status`, { activo }));
  }

  private save(request: Observable<ApiResponse<User>>): Observable<User> {
    return request.pipe(
      map(({ data }) => data),
      catchError((error) => {
        console.error('Error al guardar el usuario:', error);
        return throwError(() => new Error(rejectionReason(error, 'No se pudieron guardar los cambios')));
      })
    );
  }
}
