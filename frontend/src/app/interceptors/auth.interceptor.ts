import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { tap } from 'rxjs';

import { environment } from '../../environments/environment';
import { AuthService } from '../services/auth.service';

/** Respuestas 401 que significan que la sesión ya no vale. Una contraseña equivocada también es 401, pero no lleva código */
const SESION_TERMINADA = ['INVALID_TOKEN', 'SESSION_CLOSED'];

/** Añade el token a las peticiones de la API, y solo a ellas */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const token = auth.getToken();
  if (!token || !req.url.startsWith(`${environment.apiUrl}/`)) return next(req);

  return next(req.clone({ setHeaders: { Authorization: `Bearer ${token}` } })).pipe(
    tap({
      error: (error: HttpErrorResponse) => {
        // Varias peticiones pueden fallar a la vez, o responder tarde cuando ya hay otra sesión
        if (token !== auth.getToken()) return;
        if (error.status === 401 && SESION_TERMINADA.includes(error.error?.code)) {
          auth.sesionTerminada(error);
        } else if (error.status === 403 && auth.isAdmin()) {
          auth.revisarRol();
        }
      }
    })
  );
};
