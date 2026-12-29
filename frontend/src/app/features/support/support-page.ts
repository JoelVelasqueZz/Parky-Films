import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';

import { AuthSession } from '../../core/auth/auth-session';
import { rejectionReason } from '../../core/http/api-error';
import { formatDateTime } from '../../shared/dates';
import { SUPPORT_REASONS, SupportApi, SupportTicket, reasonText } from './support-api';

/** Ayuda y contacto. También por aquí se piden el acceso o la eliminación de datos */
@Component({
  selector: 'app-support-page',
  templateUrl: './support-page.html',
  styleUrl: './support-page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, RouterLink]
})
export class SupportPage {
  private readonly api = inject(SupportApi);
  protected readonly auth = inject(AuthSession);

  protected readonly reasons = SUPPORT_REASONS;
  protected readonly reasonText = reasonText;
  protected readonly formatDate = formatDateTime;
  protected readonly sending = signal(false);
  protected readonly sent = signal(false);
  protected readonly problem = signal('');
  protected readonly requests = signal<SupportTicket[]>([]);

  protected readonly form = new FormGroup({
    nombre: new FormControl(this.auth.user()?.nombre ?? '', {
      nonNullable: true,
      validators: [Validators.required, Validators.minLength(2)]
    }),
    correo: new FormControl(this.auth.user()?.email ?? '', {
      nonNullable: true,
      validators: [Validators.required, Validators.email]
    }),
    motivo: new FormControl('consulta', { nonNullable: true }),
    mensaje: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.minLength(10)]
    })
  });

  constructor() {
    this.load();
  }

  protected send(): void {
    if (this.sending()) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.problem.set('Completa tu nombre, un correo válido y un mensaje de al menos 10 caracteres');
      return;
    }
    this.sending.set(true);
    this.problem.set('');
    this.api.send(this.form.getRawValue()).subscribe({
      next: () => {
        this.sending.set(false);
        this.sent.set(true);
        this.form.controls.mensaje.reset();
        this.load();
      },
      error: (error) => {
        this.sending.set(false);
        this.problem.set(rejectionReason(error, 'No pudimos enviar tu mensaje'));
      }
    });
  }

  private load(): void {
    if (!this.auth.isLoggedIn()) return;
    this.api.mine().subscribe({
      next: (requests) => this.requests.set(requests),
      error: (error) => console.error('Error al cargar tus solicitudes:', error)
    });
  }
}
