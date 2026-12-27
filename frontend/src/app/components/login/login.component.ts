import { Component, OnInit, ChangeDetectionStrategy } from '@angular/core';
import { AuthService } from '../../services/auth.service';
import { Router } from '@angular/router';
import { ToastService } from '../../services/toast.service';

@Component({
  selector: 'app-login',
  standalone: false,
  templateUrl: './login.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrls: ['./login.component.css']
})
export class LoginComponent implements OnInit {
  loginData = { 
    email: '', 
    password: '' 
  };
  mensajeError = '';
  mensajeExito = '';
  mostrarPassword = false;
  recordarSesion = false;
  cargando = false;
  googleDisponible = false;

  constructor(
    private authService: AuthService,
    private router: Router,
    private toastService: ToastService
  ) {}

  // ==================== MÉTODOS DE AUTENTICACIÓN TRADICIONAL ====================
  onLogin() {
    this.cargando = true;
    this.mensajeError = '';   
    this.mensajeExito = '';   
    
    // Validaciones básicas
    if (!this.loginData.email.trim()) {
      this.toastService.showWarning('El email es requerido');
      this.cargando = false;
      return;
    }
    if (!this.loginData.password.trim()) {
      this.toastService.showWarning('La contraseña es requerida');
      this.cargando = false;
      return;
    }

    // Usar el método Observable
    this.authService.login(this.loginData.email, this.loginData.password, this.recordarSesion).subscribe({
      next: (response) => {
        if (response.success) {
          this.toastService.showSuccess(response.message || '¡Bienvenido de vuelta!');
          this.mensajeExito = response.message || '¡Bienvenido de vuelta!';
          
          // Verificar si hay URL de redirección
          const redirectUrl = localStorage.getItem('redirectUrl');
          if (redirectUrl) {
            localStorage.removeItem('redirectUrl');
            setTimeout(() => {
              window.location.href = redirectUrl;
            }, 1000);
          } else {
            // Redirigir según el rol del usuario
            setTimeout(() => {
              if (response.user?.role === 'admin') {
                this.router.navigate(['/admin']);
              } else {
                this.router.navigate(['/home']);
              }
            }, 1000);
          }
        } else {
          this.toastService.showError(response.message || 'Email o contraseña incorrectos');
          this.mensajeError = response.message || 'Email o contraseña incorrectos';
        }
        
        this.cargando = false;
      },
      error: (error) => {
        console.error('❌ Error en login:', error);
        this.toastService.showError('Error de conexión. Intenta de nuevo.');
        this.mensajeError = 'Error de conexión. Intenta de nuevo.';
        this.cargando = false;
      }
    });
  }

  togglePassword() {
    this.mostrarPassword = !this.mostrarPassword;
  }

  // ==================== MÉTODO DE OAUTH (SOLO GOOGLE) ====================
  /**
   * 🔗 Iniciar autenticación con Google
   */
  loginWithGoogle() {
    if (this.cargando) return;
    
    this.toastService.showInfo('Redirigiendo a Google...');
    
    this.authService.loginWithGoogle(this.recordarSesion);
  }

  // ==================== MÉTODOS AUXILIARES ====================

  /**
   * Limpiar mensajes de error/éxito
   */
  private limpiarMensajes() {
    this.mensajeError = '';
    this.mensajeExito = '';
  }

  // ==================== MÉTODOS DE CICLO DE VIDA ====================
  ngOnInit() {
    this.authService.googleDisponible().subscribe(disponible => this.googleDisponible = disponible);

    // Verificar si hay parámetros de error en la URL
    const urlParams = new URLSearchParams(window.location.search);
    const error = urlParams.get('error');
    
    if (error) {
      this.mostrarErrorOAuth(error);
    }
  }

  /**
   * Mostrar error de OAuth basado en el parámetro
   */
  private mostrarErrorOAuth(error: string) {
    let mensaje = '';
    
    switch (error) {
      case 'oauth_failed':
        mensaje = 'No se pudo entrar con Google. Inténtalo de nuevo.';
        break;
      case 'oauth_error':
        mensaje = 'Ocurrió un error al entrar con Google. Inténtalo más tarde.';
        break;
      case 'access_denied':
        mensaje = 'Cancelaste el acceso con Google.';
        break;
      case 'correo_sin_verificar':
        mensaje = 'Google no confirma que ese correo sea tuyo. Entra con tu correo y contraseña.';
        break;
      case 'cuenta_inactiva':
        mensaje = 'Esta cuenta está desactivada. Pide a un administrador que la active.';
        break;
      case 'otra_cuenta_google':
        mensaje = 'Ese correo ya está enlazado con otra cuenta de Google.';
        break;
      case 'google_no_disponible':
        mensaje = 'El acceso con Google no está configurado en este servidor.';
        break;
      default:
        mensaje = 'No se pudo iniciar sesión. Inténtalo de nuevo.';
    }
    
    this.toastService.showError(mensaje);
    this.mensajeError = mensaje;
    
    // Limpiar la URL
    window.history.replaceState({}, document.title, window.location.pathname);
  }
}