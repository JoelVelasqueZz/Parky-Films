import { Injectable } from '@angular/core';
import { HttpErrorResponse, HttpInterceptor, HttpRequest, HttpHandler, HttpEvent } from '@angular/common/http';
import { Observable, tap } from 'rxjs';
import { AuthService } from '../services/auth.service';
import { environment } from '../../environments/environment';

/** Respuestas 401 que significan que la sesión ya no vale. Una contraseña equivocada también es 401, pero no lleva código */
const SESION_TERMINADA = ['INVALID_TOKEN', 'SESSION_CLOSED'];

/** Añade el token a las peticiones de la API, y solo a ellas */
@Injectable()
export class AuthInterceptor implements HttpInterceptor {
  constructor(private authService: AuthService) {}

  intercept(req: HttpRequest<any>, next: HttpHandler): Observable<HttpEvent<any>> {
    const token = this.authService.getToken();
    if (!token || !req.url.startsWith(`${environment.apiUrl}/`)) return next.handle(req);

    return next.handle(req.clone({ setHeaders: { 'Authorization': `Bearer ${token}` } })).pipe(
      tap({
        error: (error: HttpErrorResponse) => {
          // Varias peticiones pueden fallar a la vez, o responder tarde cuando ya hay otra sesión
          if (token !== this.authService.getToken()) return;
          if (error.status === 401 && SESION_TERMINADA.includes(error.error?.code)) {
            this.authService.sesionTerminada(error);
          } else if (error.status === 403 && this.authService.isAdmin()) {
            this.authService.revisarRol();
          }
        }
      })
    );
  }
}
