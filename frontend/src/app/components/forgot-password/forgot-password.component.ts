import { Component,isDevMode,ChangeDetectionStrategy } from '@angular/core';
import { PasswordResetService } from '../../services/password-reset.service';
import { ReactiveFormsModule, FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';

@Component({
    selector: 'app-forgot-password',
    templateUrl: './forgot-password.component.html',
    changeDetection: ChangeDetectionStrategy.Eager,
    styleUrls: ['./forgot-password.component.css'],
    imports: [ReactiveFormsModule, FormsModule, RouterLink]
})
export class ForgotPasswordComponent {
  email = '';
  mensajeError = '';
  cargando = false;
  emailEnviado = false;
  /** En desarrollo, la pantalla explica dónde aparece el enlace si el servidor no tiene correo */
  readonly modoDesarrollo = isDevMode();

  constructor(private passwordResetService: PasswordResetService) {}

  onSubmit(): void {
    this.mensajeError = '';

    if (!this.email.trim()) {
      this.mensajeError = 'Escribe tu correo.';
      return;
    }
    if (!this.passwordResetService.isValidEmail(this.email)) {
      this.mensajeError = 'Revisa el formato del correo.';
      return;
    }

    this.cargando = true;
    this.passwordResetService.requestPasswordReset(this.email.trim()).subscribe({
      next: (response) => {
        this.cargando = false;
        if (response.success) {
          this.emailEnviado = true;
        } else {
          this.mensajeError = response.message;
        }
      },
      error: () => {
        this.cargando = false;
        this.mensajeError = 'No pudimos conectar con el servidor. Inténtalo de nuevo.';
      }
    });
  }

  usarOtroCorreo(): void {
    this.emailEnviado = false;
    this.mensajeError = '';
  }
}
