import { ChangeDetectionStrategy, Component, inject, input, linkedSignal, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

import { User } from '../../../../core/auth/auth-session';
import { closeModal } from '../../../../shared/modal';
import { Toaster } from '../../../../shared/toast/toaster';
import { UserApi } from '../../../account/user-api';

/** Ventana para cambiar el nombre, el correo y el rol de una cuenta */
@Component({
  selector: 'app-user-edit-dialog',
  templateUrl: './user-edit-dialog.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule]
})
export class UserEditDialog {
  private readonly userApi = inject(UserApi);
  private readonly toaster = inject(Toaster);

  readonly user = input<User | null>(null);
  readonly saved = output<User>();

  // Cada vez que se abre, el formulario vuelve a los datos de la cuenta
  protected readonly form = linkedSignal(() => ({
    nombre: this.user()?.nombre ?? '',
    email: this.user()?.email ?? '',
    role: this.user()?.role ?? ('cliente' as const)
  }));
  protected readonly error = linkedSignal(() => {
    this.user();
    return '';
  });
  protected readonly saving = signal(false);

  protected save(): void {
    const user = this.user();
    if (!user || this.saving()) return;

    this.saving.set(true);
    this.error.set('');
    this.userApi.update(user.id, this.form()).subscribe({
      next: (updated) => {
        this.saved.emit(updated);
        this.toaster.showSuccess(`Datos de ${updated.nombre} actualizados`);
        this.saving.set(false);
        closeModal('userEditModal');
      },
      error: (error: Error) => {
        this.error.set(error.message);
        this.saving.set(false);
      }
    });
  }
}
