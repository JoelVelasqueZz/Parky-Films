import { Injectable, computed, inject, signal } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { ActivatedRouteSnapshot, Router } from '@angular/router';
import { Observable, of, throwError } from 'rxjs';
import { map, catchError, tap } from 'rxjs/operators';
import { environment } from '../../../environments/environment';
import { Toaster } from '../../shared/toast/toaster';
import { rejectionReason } from '../../core/http/api-error';
import { ApiResponse } from '../../core/http/api-response';

/** Motivo que dio el servidor al rechazar una petición */
/**
 * Sesión del usuario. La duración la decide el servidor: aquí solo se guarda el token
 * y se reacciona cuando deja de servir.
 */
@Injectable({
  providedIn: 'root'
})
export class AuthSession {
  private http = inject(HttpClient);
  private router = inject(Router);
  private toaster = inject(Toaster);

  private readonly API_URL = environment.apiUrl;

  private readonly currentUser = signal<User | null>(null);
  private token: string | null = null;
  private checkingRole = false;

  /** `null` sin sesión */
  readonly user = this.currentUser.asReadonly();
  readonly isLoggedIn = computed(() => this.currentUser() !== null);
  readonly isAdmin = computed(() => this.currentUser()?.role === 'admin');
  /** Personal del cine: valida entradas y atiende el bar */
  readonly isStaff = computed(() => ['admin', 'empleado'].includes(this.currentUser()?.role ?? ''));
  readonly userName = computed(() => this.currentUser()?.nombre || 'Usuario');

  constructor() {
    this.loadFromStorage();
    // Los datos guardados pueden haber cambiado: se confirman con el servidor al abrir la app
    if (this.isLoggedIn()) {
      setTimeout(() => this.verifyToken().subscribe());
    }
  }

  // ==================== ENTRAR Y SALIR ====================

  register(data: RegisterData): Observable<AuthResponse> {
    const { nombre, email, password, confirmarPassword, aceptaTerminos, mayorDe15 } = data;
    return this.enter(
      'register',
      { nombre, email, password, confirmarPassword, aceptaTerminos, mayorDe15 },
      'Usuario registrado exitosamente',
      'Error al registrar usuario'
    );
  }

  /** Con `recordar`, la sesión dura 30 días. Sin él, se cierra tras 2 horas sin actividad */
  login(email: string, password: string, recordar = false): Observable<AuthResponse> {
    return this.enter('login', { email, password, recordar }, 'Login exitoso', 'Error al iniciar sesión');
  }

  private enter(path: string, body: object, success: string, fallback: string): Observable<AuthResponse> {
    return this.http.post<ApiResponse<SessionData>>(`${this.API_URL}/auth/${path}`, body).pipe(
      map(({ data }) => {
        this.saveSession(data.token, data.user);
        return { success: true, message: success, user: this.currentUser()! };
      }),
      catchError((error) => {
        console.error('Error de acceso:', error);
        return of({ success: false, message: rejectionReason(error, fallback) });
      })
    );
  }

  /** El servidor solo ofrece Google si tiene sus credenciales */
  googleAvailable(): Observable<boolean> {
    return this.http.get<ApiResponse<{ google: boolean }>>(`${this.API_URL}/auth/providers`).pipe(
      map(({ data }) => data.google === true),
      catchError(() => of(false))
    );
  }

  loginWithGoogle(recordar = false): void {
    window.location.href = `${this.API_URL}/auth/google${recordar ? '?recordar=1' : ''}`;
  }

  /** Al volver de Google, pide la sesión con la cookie que dejó el servidor. Sirve una sola vez */
  completeGoogle(): Observable<{ contrasenaAnulada: boolean }> {
    return this.http
      .post<ApiResponse<SessionData>>(`${this.API_URL}/auth/oauth/complete`, {}, { withCredentials: true })
      .pipe(
        map(({ data }) => {
          this.saveSession(data.token, data.user);
          return { contrasenaAnulada: data.contrasenaAnulada === true };
        }),
        catchError((error) =>
          throwError(
            () => new Error(rejectionReason(error, 'No se pudo completar el acceso con Google. Inténtalo de nuevo.'))
          )
        )
      );
  }

  /** Cierra la sesión también en el servidor: el token deja de servir */
  logout(): void {
    if (this.token) {
      this.http.post(`${this.API_URL}/auth/logout`, {}).subscribe({
        error: (error) => console.error('Error en logout:', error)
      });
    }
    this.clear();
  }

  /** Si el servidor la rechaza, el error lleva el motivo */
  /** Borra la sesión de este navegador sin avisar al servidor: la cuenta ya no existe */
  forget(): void {
    this.clear();
  }

  changePassword(currentPassword: string, newPassword: string, confirmNewPassword: string): Observable<string> {
    const body = { currentPassword, newPassword, confirmNewPassword };
    return this.http.put(`${this.API_URL}/auth/change-password`, body).pipe(
      map(() => 'Contraseña actualizada. Cerramos tus otras sesiones.'),
      catchError((error) => throwError(() => new Error(rejectionReason(error, 'No se pudo cambiar la contraseña'))))
    );
  }

  // ==================== SESIÓN ====================

  /** Actualiza los datos y el rol con lo que dice el servidor. Un fallo de conexión no cierra la sesión */
  verifyToken(): Observable<boolean> {
    if (!this.token) return of(false);
    const token = this.token;

    return this.http.get<ApiResponse<{ user: User }>>(`${this.API_URL}/auth/verify`).pipe(
      tap(({ data }) => {
        // Mientras respondía pudo salir o entrar con otra cuenta
        if (token === this.token) this.saveSession(token, data.user);
      }),
      map(() => true),
      catchError(() => of(false))
    );
  }

  /** Vuelve a consultar los datos después de cambiarlos en el perfil */
  updateUser(changes: Partial<User>): void {
    const user = this.currentUser();
    if (this.token && user) {
      this.saveSession(this.token, { ...user, ...changes });
    }
  }

  /**
   * El servidor dio la sesión por terminada. En una página que la necesita, o al intentar una acción,
   * lleva al login y después se vuelve a la misma página.
   */
  sessionEnded(error: HttpErrorResponse): void {
    this.clear();
    this.toaster.showWarning(rejectionReason(error, 'Tu sesión terminó. Vuelve a iniciar sesión.'));

    const onStartup = error.url?.endsWith('/auth/verify');
    if (!onStartup || this.requiresSession(this.router.routerState.snapshot.root)) {
      if (!this.router.url.startsWith('/login')) localStorage.setItem('redirectUrl', this.router.url);
      this.router.navigate(['/login']);
    }
  }

  /** El servidor negó algo al personal: si ya no lo es, deja la sección */
  checkRole(): void {
    if (this.checkingRole) return;
    this.checkingRole = true;

    this.verifyToken().subscribe(() => {
      this.checkingRole = false;
      const { url } = this.router;
      const lost = (url.startsWith('/admin') && !this.isAdmin()) || (url.startsWith('/empleado') && !this.isStaff());
      if (this.isLoggedIn() && lost) {
        this.toaster.showWarning('Tu cuenta ya no tiene esos permisos.');
        this.router.navigate(['/home']);
      }
    });
  }

  private requiresSession(route: ActivatedRouteSnapshot | null): boolean {
    for (let r = route; r; r = r.firstChild) {
      if (r.routeConfig?.canActivate?.length) return true;
    }
    return false;
  }

  /** Otra pestaña pudo iniciar sesión: los guards lo comprueban antes de decidir */
  restoreSessionIfNeeded(): void {
    if (!this.isLoggedIn()) {
      this.loadFromStorage();
    }
  }

  getToken(): string | null {
    return this.token;
  }

  // ==================== MÉTODOS PRIVADOS ====================

  private saveSession(token: string, apiUser: User): void {
    this.token = token;
    this.currentUser.set({
      id: apiUser.id,
      nombre: apiUser.nombre,
      email: apiUser.email,
      role: apiUser.role,
      avatar: apiUser.avatar,
      fechaRegistro: apiUser.fechaRegistro,
      isActive: true,
      oauthProvider: apiUser.oauthProvider,
      tienePassword: apiUser.tienePassword
    });

    try {
      localStorage.setItem('auth_token', token);
      localStorage.setItem('current_user', JSON.stringify(this.currentUser()));
      localStorage.setItem('is_authenticated', 'true');
    } catch (error) {
      console.error('Error al guardar la sesión:', error);
    }
  }

  private loadFromStorage(): void {
    try {
      const token = localStorage.getItem('auth_token');
      const user = JSON.parse(localStorage.getItem('current_user') || 'null');
      if (!token || !user?.id) return;

      this.token = token;
      this.currentUser.set(user);
    } catch (error) {
      console.error('Error al cargar la sesión:', error);
      this.clear();
    }
  }

  private clear(): void {
    this.token = null;
    this.currentUser.set(null);
    ['auth_token', 'current_user', 'is_authenticated', 'redirectUrl'].forEach((key) => localStorage.removeItem(key));
  }
}

// ==================== INTERFACES ====================

export type Role = 'admin' | 'empleado' | 'cliente';

export const ROLE_LABELS: Record<Role, string> = { admin: 'Administrador', empleado: 'Empleado', cliente: 'Cliente' };
/** A dónde llega cada rol al iniciar sesión */
export const HOME_BY_ROLE: Record<Role, string> = { admin: '/admin', empleado: '/empleado', cliente: '/home' };

export interface User {
  id: number;
  nombre: string;
  email: string;
  role: Role;
  avatar: string;
  fechaRegistro?: string;
  isActive?: boolean;
  oauthProvider?: string | null;
  tienePassword?: boolean;
}

export interface RegisterData {
  nombre: string;
  email: string;
  password: string;
  confirmarPassword: string;
  aceptaTerminos: boolean;
  mayorDe15: boolean;
}

export interface AuthResponse {
  success: boolean;
  message: string;
  user?: User;
}

interface SessionData {
  token: string;
  user: User;
  contrasenaAnulada?: boolean;
}
