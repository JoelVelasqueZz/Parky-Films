import { ChangeDetectionStrategy, Component, inject, isDevMode, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';

import { apiError } from '../../../core/http/api-error';
import { PasswordResetApi } from '../password-reset-api';
import { isValidEmail } from '../validation';

@Component({
  selector: 'app-forgot-password',
  templateUrl: './forgot-password.html',
  styleUrl: './forgot-password.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, RouterLink]
})
export class ForgotPassword {
  private resetApi = inject(PasswordResetApi);

  protected readonly email = signal('');
  protected readonly errorText = signal('');
  protected readonly loading = signal(false);
  protected readonly sent = signal(false);
  /** En desarrollo, la pantalla explica dónde aparece el enlace si el servidor no tiene correo */
  protected readonly devMode = isDevMode();

  protected send(): void {
    this.errorText.set('');
    const email = this.email().trim();

    if (!email) {
      this.errorText.set('Escribe tu correo.');
      return;
    }
    if (!isValidEmail(this.email())) {
      this.errorText.set('Revisa el formato del correo.');
      return;
    }

    this.loading.set(true);
    this.resetApi.requestReset(email).subscribe({
      next: () => {
        this.loading.set(false);
        this.sent.set(true);
      },
      error: (error) => {
        console.error('Error en solicitud de recuperación:', error);
        this.loading.set(false);
        this.errorText.set(apiError(error).error || 'Error al enviar el email de recuperación');
      }
    });
  }

  protected useAnotherEmail(): void {
    this.sent.set(false);
    this.errorText.set('');
  }
}
