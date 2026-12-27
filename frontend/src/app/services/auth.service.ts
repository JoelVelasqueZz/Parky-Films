import { Injectable } from '@angular/core';
import { HttpClient, HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { ActivatedRouteSnapshot, Router } from '@angular/router';
import { Observable, BehaviorSubject, of, throwError } from 'rxjs';
import { map, catchError, tap } from 'rxjs/operators';
import { environment } from '../../environments/environment';
import { ToastService } from './toast.service';

/** Motivo que dio el servidor al rechazar una petición */
export function motivoDelRechazo(error: any, porDefecto: string): string {
  const cuerpo = error?.error;
  return cuerpo?.errors?.[0]?.message || cuerpo?.error || cuerpo?.message || porDefecto;
}

/**
 * Sesión del usuario. La duración la decide el servidor: aquí solo se guarda el token
 * y se reacciona cuando deja de servir.
 */
@Injectable({
  providedIn: 'root'
})
export class AuthService {
  private readonly API_URL = environment.apiUrl;

  public isAuthenticated: boolean = false;
  private currentUser: Usuario | null = null;
  private authToken: string | null = null;

  private authStatusSubject = new BehaviorSubject<boolean>(false);
  public authStatus$ = this.authStatusSubject.asObservable();

  private currentUserSubject = new BehaviorSubject<Usuario | null>(null);
  public currentUser$ = this.currentUserSubject.asObservable();

  constructor(
    private http: HttpClient,
    private router: Router,
    private toastService: ToastService
  ) {
    this.loadAuthFromStorage();
    // Los datos guardados pueden haber cambiado: se confirman con el servidor al abrir la app
    if (this.isLoggedIn()) {
      setTimeout(() => this.verifyToken().subscribe());
    }
  }

  // ==================== ENTRAR Y SALIR ====================

  register(registroData: RegistroUsuario): Observable<AuthResponse> {
    const { nombre, email, password, confirmarPassword } = registroData;
    return this.entrar('register', { nombre, email, password, confirmarPassword }, 'Error al registrar usuario');
  }

  /** Con `recordar`, la sesión dura 30 días. Sin él, se cierra tras 2 horas sin actividad */
  login(email: string, password: string, recordar = false): Observable<AuthResponse> {
    return this.entrar('login', { email, password, recordar }, 'Error al iniciar sesión');
  }

  private entrar(ruta: string, cuerpo: object, porDefecto: string): Observable<AuthResponse> {
    return this.http.post<any>(`${this.API_URL}/auth/${ruta}`, cuerpo).pipe(
      map(response => {
        this.guardarSesion(response.data.token, response.data.user);
        return { success: true, message: response.message, user: this.currentUser! };
      }),
      catchError(error => {
        console.error('❌ Error de acceso:', error);
        return of({ success: false, message: motivoDelRechazo(error, porDefecto) });
      })
    );
  }

  /** El servidor solo ofrece Google si tiene sus credenciales */
  googleDisponible(): Observable<boolean> {
    return this.http.get<any>(`${this.API_URL}/auth/providers`).pipe(
      map(response => response.data.google === true),
      catchError(() => of(false))
    );
  }

  loginWithGoogle(recordar = false): void {
    window.location.href = `${this.API_URL}/auth/google${recordar ? '?recordar=1' : ''}`;
  }

  /** Al volver de Google, pide la sesión con la cookie que dejó el servidor. Sirve una sola vez */
  completarGoogle(): Observable<{ contrasenaAnulada: boolean }> {
    return this.http.post<any>(`${this.API_URL}/auth/oauth/complete`, {}, { withCredentials: true }).pipe(
      map(response => {
        this.guardarSesion(response.data.token, response.data.user);
        return { contrasenaAnulada: response.data.contrasenaAnulada === true };
      }),
      catchError(error => throwError(() => new Error(motivoDelRechazo(error, 'No se pudo completar el acceso con Google. Inténtalo de nuevo.'))))
    );
  }

  /** Cierra la sesión también en el servidor: el token deja de servir */
  logout(): void {
    if (this.authToken) {
      this.http.post(`${this.API_URL}/auth/logout`, {}, { headers: this.getAuthHeaders() }).subscribe({
        error: (error) => console.error('⚠️ Error en logout:', error)
      });
    }
    this.clearAuthData();
  }

  /** Si el servidor la rechaza, el error lleva el motivo */
  changePassword(currentPassword: string, newPassword: string, confirmNewPassword: string): Observable<string> {
    const cuerpo = { currentPassword, newPassword, confirmNewPassword };
    return this.http.put<any>(`${this.API_URL}/auth/change-password`, cuerpo).pipe(
      map(response => response.message),
      catchError(error => throwError(() => new Error(motivoDelRechazo(error, 'No se pudo cambiar la contraseña'))))
    );
  }

  // ==================== SESIÓN ====================

  /** Actualiza los datos y el rol con lo que dice el servidor. Un fallo de conexión no cierra la sesión */
  verifyToken(): Observable<boolean> {
    if (!this.authToken) return of(false);
    const token = this.authToken;

    return this.http.get<any>(`${this.API_URL}/auth/verify`).pipe(
      tap(response => {
        // Mientras respondía pudo salir o entrar con otra cuenta
        if (token === this.authToken) this.guardarSesion(token, response.data.user);
      }),
      map(() => true),
      catchError(() => of(false))
    );
  }

  /** Vuelve a consultar los datos después de cambiarlos en el perfil */
  actualizarUsuario(usuario: Partial<Usuario>): void {
    if (this.authToken && this.currentUser) {
      this.guardarSesion(this.authToken, { ...this.currentUser, ...usuario });
    }
  }

  /**
   * El servidor dio la sesión por terminada. En una página que la necesita, o al intentar una acción,
   * lleva al login y después se vuelve a la misma página.
   */
  sesionTerminada(error: HttpErrorResponse): void {
    this.clearAuthData();
    this.toastService.showWarning(motivoDelRechazo(error, 'Tu sesión terminó. Vuelve a iniciar sesión.'));

    const alAbrir = error.url?.endsWith('/auth/verify');
    if (!alAbrir || this.exigeSesion(this.router.routerState.snapshot.root)) {
      if (!this.router.url.startsWith('/login')) localStorage.setItem('redirectUrl', this.router.url);
      this.router.navigate(['/login']);
    }
  }

  private revisandoRol = false;

  /** El servidor negó algo a un administrador: si ya no lo es, deja el panel */
  revisarRol(): void {
    if (this.revisandoRol) return;
    this.revisandoRol = true;

    this.verifyToken().subscribe(() => {
      this.revisandoRol = false;
      if (this.isLoggedIn() && !this.isAdmin() && this.router.url.startsWith('/admin')) {
        this.toastService.showWarning('Tu cuenta ya no tiene permisos de administrador.');
        this.router.navigate(['/home']);
      }
    });
  }

  private exigeSesion(ruta: ActivatedRouteSnapshot | null): boolean {
    for (let r = ruta; r; r = r.firstChild) {
      if (r.routeConfig?.canActivate?.length) return true;
    }
    return false;
  }

  /** Otra pestaña pudo iniciar sesión: los guards lo comprueban antes de decidir */
  public restoreSessionIfNeeded(): void {
    if (!this.isLoggedIn()) {
      this.loadAuthFromStorage();
    }
  }

  // ==================== CONSULTAS ====================

  isLoggedIn(): boolean {
    return this.isAuthenticated && this.currentUser !== null && this.authToken !== null;
  }

  isAdmin(): boolean {
    return this.isLoggedIn() && this.currentUser?.role === 'admin';
  }

  getCurrentUser(): Usuario | null {
    return this.currentUser;
  }

  getToken(): string | null {
    return this.authToken;
  }

  getCurrentUserName(): string {
    return this.currentUser?.nombre || 'Usuario';
  }

  // ==================== MÉTODOS PRIVADOS ====================

  private guardarSesion(token: string, usuario: any): void {
    this.authToken = token;
    this.currentUser = this.convertApiUser(usuario);
    this.isAuthenticated = true;

    try {
      localStorage.setItem('auth_token', token);
      localStorage.setItem('current_user', JSON.stringify(this.currentUser));
      localStorage.setItem('is_authenticated', 'true');
    } catch (error) {
      console.error('❌ Error al guardar la sesión:', error);
    }
    this.updateAuthState();
  }

  private convertApiUser(apiUser: any): Usuario {
    return {
      id: apiUser.id,
      nombre: apiUser.nombre,
      email: apiUser.email,
      role: apiUser.role as 'admin' | 'cliente',
      avatar: apiUser.avatar,
      fechaRegistro: apiUser.fechaRegistro,
      isActive: true,
      oauthProvider: apiUser.oauthProvider,
      tienePassword: apiUser.tienePassword
    };
  }

  private getAuthHeaders(): HttpHeaders {
    return new HttpHeaders({ 'Authorization': `Bearer ${this.authToken}` });
  }

  private updateAuthState(): void {
    this.authStatusSubject.next(this.isAuthenticated);
    this.currentUserSubject.next(this.currentUser);
  }

  private loadAuthFromStorage(): void {
    try {
      const token = localStorage.getItem('auth_token');
      const usuario = JSON.parse(localStorage.getItem('current_user') || 'null');
      if (!token || !usuario?.id) return;

      this.authToken = token;
      this.currentUser = usuario;
      this.isAuthenticated = true;
      this.updateAuthState();
    } catch (error) {
      console.error('❌ Error al cargar la sesión:', error);
      this.clearAuthData();
    }
  }

  private clearAuthData(): void {
    this.currentUser = null;
    this.authToken = null;
    this.isAuthenticated = false;
    ['auth_token', 'current_user', 'is_authenticated', 'redirectUrl'].forEach((clave) => localStorage.removeItem(clave));
    this.updateAuthState();
  }
}

// ==================== INTERFACES ====================

export interface Usuario {
  id: number;
  nombre: string;
  email: string;
  role: 'admin' | 'cliente';
  avatar: string;
  fechaRegistro?: string;
  isActive?: boolean;
  oauthProvider?: string | null;
  tienePassword?: boolean;
}

export interface RegistroUsuario {
  nombre: string;
  email: string;
  password: string;
  confirmarPassword: string;
}

export interface AuthResponse {
  success: boolean;
  message: string;
  user?: Usuario;
}
