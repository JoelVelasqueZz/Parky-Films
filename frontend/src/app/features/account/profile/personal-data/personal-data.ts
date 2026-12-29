import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';

import { rejectionReason } from '../../../../core/http/api-error';
import { today } from '../../../../shared/dates';
import { Toaster } from '../../../../shared/toast/toaster';
import { AccountApi, DocumentType, ProfileData } from '../../account-api';

const text = () => new FormControl('', { nonNullable: true });

/** Datos opcionales de la persona: todo se puede dejar vacío */
@Component({
  selector: 'app-personal-data',
  templateUrl: './personal-data.html',
  styleUrl: '../panel.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule]
})
export class PersonalData {
  private readonly api = inject(AccountApi);
  private readonly toaster = inject(Toaster);

  protected readonly today = today();
  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly problem = signal('');
  protected readonly form = new FormGroup({
    apellido: text(),
    telefono: text(),
    documentoTipo: text(),
    documento: text(),
    fechaNacimiento: text()
  });

  constructor() {
    this.api.get().subscribe({
      next: (account) => {
        this.form.setValue({
          apellido: account.apellido ?? '',
          telefono: account.telefono ?? '',
          documentoTipo: account.documentoTipo ?? '',
          documento: account.documento ?? '',
          fechaNacimiento: account.fechaNacimiento ?? ''
        });
        this.loading.set(false);
      },
      error: () => {
        this.problem.set('No pudimos cargar tus datos. Vuelve a entrar en la sección.');
        this.loading.set(false);
      }
    });
  }

  protected save(): void {
    if (this.saving()) return;
    const values = this.form.getRawValue();
    const changes: ProfileData = {
      apellido: values.apellido.trim() || null,
      telefono: values.telefono.trim() || null,
      documentoTipo: (values.documentoTipo || null) as DocumentType | null,
      documento: values.documento.trim() || null,
      fechaNacimiento: values.fechaNacimiento || null
    };

    this.saving.set(true);
    this.problem.set('');
    this.api.update(changes).subscribe({
      next: () => {
        this.saving.set(false);
        this.toaster.showSuccess('Datos guardados');
      },
      error: (error) => {
        this.saving.set(false);
        this.problem.set(rejectionReason(error, 'No pudimos guardar tus datos'));
      }
    });
  }
}
