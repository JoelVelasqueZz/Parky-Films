import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';

import { AuthSession } from '../../../core/auth/auth-session';
import { Toaster } from '../../../shared/toast/toaster';

/** Motivos con los que el servidor devuelve al login cuando falla el acceso con Google */
const GOOGLE_ERRORS: Record<string, string> = {
  oauth_failed: 'No se pudo entrar con Google. Inténtalo de nuevo.',
  oauth_error: 'Ocurrió un error al entrar con Google. Inténtalo más tarde.',
  access_denied: 'Cancelaste el acceso con Google.',
  correo_sin_verificar: 'Google no confirma que ese correo sea tuyo. Entra con tu correo y contraseña.',
  cuenta_inactiva: 'Esta cuenta está desactivada. Pide a un administrador que la active.',
  otra_cuenta_google: 'Ese correo ya está enlazado con otra cuenta de Google.',
  google_no_disponible: 'El acceso con Google no está configurado en este servidor.'
};

@Component({
  selector: 'app-login',
  templateUrl: './login.html',
  styleUrl: './login.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, RouterLink]
})
export class Login implements OnInit {
  private auth = inject(AuthSession);
  private router = inject(Router);
  private toaster = inject(Toaster);

  protected readonly email = signal('');
  protected readonly password = signal('');
  protected readonly remember = signal(false);
  protected readonly showPassword = signal(false);
  protected readonly loading = signal(false);
  protected readonly errorText = signal('');
  protected readonly successText = signal('');
  protected readonly googleAvailable = toSignal(this.auth.googleAvailable(), { initialValue: false });

  ngOnInit(): void {
    const error = new URLSearchParams(window.location.search).get('error');
    if (error) this.showGoogleError(error);
  }

  protected logIn(): void {
    this.errorText.set('');
    this.successText.set('');

    if (!this.email().trim()) {
      this.toaster.showWarning('El email es requerido');
      return;
    }
    if (!this.password().trim()) {
      this.toaster.showWarning('La contraseña es requerida');
      return;
    }

    this.loading.set(true);
    this.auth.login(this.email(), this.password(), this.remember()).subscribe(({ success, message, user }) => {
      this.loading.set(false);
      if (!success) {
        this.toaster.showError(message);
        this.errorText.set(message);
        return;
      }

      this.toaster.showSuccess(message);
      this.successText.set(message);

      const redirectUrl = localStorage.getItem('redirectUrl');
      localStorage.removeItem('redirectUrl');
      setTimeout(() => {
        if (redirectUrl) window.location.href = redirectUrl;
        else this.router.navigate([user?.role === 'admin' ? '/admin' : '/home']);
      }, 1000);
    });
  }

  protected logInWithGoogle(): void {
    this.toaster.showInfo('Redirigiendo a Google...');
    this.auth.loginWithGoogle(this.remember());
  }

  private showGoogleError(error: string): void {
    const message = GOOGLE_ERRORS[error] ?? 'No se pudo iniciar sesión. Inténtalo de nuevo.';
    this.toaster.showError(message);
    this.errorText.set(message);
    window.history.replaceState({}, document.title, window.location.pathname);
  }
}
