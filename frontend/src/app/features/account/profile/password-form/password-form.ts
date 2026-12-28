import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';

import { AuthSession } from '../../../../core/auth/auth-session';
import { Toaster } from '../../../../shared/toast/toaster';
import { passwordStrength } from '../../../auth/validation';

/** Cambio de contraseña. Quien entra con Google puede pedir un enlace para crear una */
@Component({
  selector: 'app-password-form',
  templateUrl: './password-form.html',
  styleUrls: ['../panel.css', './password-form.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, RouterLink]
})
export class PasswordForm {
  private toaster = inject(Toaster);
  protected readonly auth = inject(AuthSession);

  protected readonly current = signal('');
  protected readonly next = signal('');
  protected readonly confirmation = signal('');
  protected readonly errorText = signal('');
  protected readonly saving = signal(false);

  protected save(): void {
    this.errorText.set(this.problem());
    if (this.errorText()) return;

    this.saving.set(true);
    this.auth.changePassword(this.current(), this.next(), this.confirmation()).subscribe({
      next: (message) => {
        this.toaster.showSuccess(message);
        this.current.set('');
        this.next.set('');
        this.confirmation.set('');
        this.saving.set(false);
      },
      error: (error: Error) => {
        this.errorText.set(error.message);
        this.saving.set(false);
      }
    });
  }

  private problem(): string {
    if (!this.current()) return 'Escribe tu contraseña actual.';
    if (!passwordStrength(this.next()).valid) return 'Usa una contraseña nueva de entre 8 y 72 caracteres.';
    return this.next() === this.confirmation() ? '' : 'Las contraseñas nuevas no coinciden.';
  }
}
