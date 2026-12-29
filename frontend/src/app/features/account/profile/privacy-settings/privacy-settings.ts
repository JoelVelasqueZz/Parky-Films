import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';

import { AuthSession } from '../../../../core/auth/auth-session';
import { rejectionReason } from '../../../../core/http/api-error';
import { Confirmer } from '../../../../shared/confirm/confirmer';
import { Toaster } from '../../../../shared/toast/toaster';
import { Account, AccountApi, Permissions } from '../../account-api';

/** Permisos, textos legales y eliminar la cuenta */
@Component({
  selector: 'app-privacy-settings',
  templateUrl: './privacy-settings.html',
  styleUrls: ['../panel.css', './privacy-settings.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, RouterLink]
})
export class PrivacySettings {
  private readonly api = inject(AccountApi);
  private readonly auth = inject(AuthSession);
  private readonly router = inject(Router);
  private readonly toaster = inject(Toaster);
  private readonly confirmer = inject(Confirmer);

  protected readonly account = signal<Account | null>(null);
  /** Las cuentas que solo entran con Google no tienen contraseña que escribir */
  protected readonly hasPassword = this.auth.user()?.tienePassword !== false;
  protected readonly confirmation = new FormControl('', { nonNullable: true });
  protected readonly problem = signal('');
  protected readonly deleting = signal(false);

  constructor() {
    this.api.get().subscribe({
      next: (account) => this.account.set(account),
      error: () => this.problem.set('No pudimos cargar tus permisos. Vuelve a entrar en la sección.')
    });
  }

  protected toggle(name: keyof Permissions, event: Event): void {
    const box = event.target as HTMLInputElement;
    const value = box.checked;
    this.api.setPermissions({ [name]: value }).subscribe({
      next: (account) => {
        this.account.set(account);
        this.toaster.showSuccess('Permiso guardado');
      },
      error: (error) => {
        box.checked = !value;
        this.toaster.showError(rejectionReason(error, 'No pudimos guardar el permiso'));
      }
    });
  }

  protected async deleteAccount(): Promise<void> {
    const typed = this.confirmation.value;
    if (!typed) {
      this.problem.set(this.hasPassword ? 'Escribe tu contraseña para confirmar' : 'Escribe ELIMINAR para confirmar');
      return;
    }
    const accepted = await this.confirmer.ask({
      title: 'Eliminar mi cuenta',
      lines: ['No se puede deshacer. Perderás tus puntos y no podrás volver a entrar.'],
      accept: 'Eliminar para siempre',
      reject: 'Conservar mi cuenta'
    });
    if (!accepted) return;

    this.deleting.set(true);
    this.problem.set('');
    this.api.remove(this.hasPassword ? { password: typed } : { confirmacion: typed }).subscribe({
      next: () => {
        this.auth.forget();
        this.toaster.showSuccess('Tu cuenta se eliminó');
        this.router.navigate(['/home']);
      },
      error: (error) => {
        this.deleting.set(false);
        this.problem.set(rejectionReason(error, 'No pudimos eliminar la cuenta'));
      }
    });
  }
}
