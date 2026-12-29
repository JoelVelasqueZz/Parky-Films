import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';

import { rejectionReason } from '../../../core/http/api-error';
import { formatDateTime } from '../../../shared/dates';
import { Toaster } from '../../../shared/toast/toaster';
import { SupportApi, SupportTicket, reasonText } from '../../support/support-api';

/** Lo que llegó por el formulario de soporte */
@Component({
  selector: 'app-admin-support',
  template: `
    <p class="text-muted">
      Las solicitudes sobre datos personales se responden en un máximo de 15 días. La respuesta se muestra a quien tiene
      cuenta; a los demás hay que escribirles a su correo.
    </p>
    @if (requests(); as list) {
      <ul>
        @for (request of list; track request.id) {
          <li>
            <p>
              <b>{{ reasonText(request.motivo) }}</b> · {{ request.nombre }} ({{ request.correo }}) ·
              {{ formatDate(request.fechaCreacion) }}
              <span class="sello" [class]="request.estado === 'atendida' ? 'ok' : 'alerta'">
                {{ request.estado === 'atendida' ? 'Atendida' : 'Pendiente' }}
              </span>
            </p>
            <p class="mensaje">{{ request.mensaje }}</p>
            @if (request.estado === 'pendiente') {
              <form (submit)="$event.preventDefault(); attend(request, answer.value)">
                <label class="visually-hidden" [for]="'respuesta-' + request.id">Respuesta</label>
                <textarea
                  #answer
                  class="form-control"
                  rows="2"
                  maxlength="2000"
                  placeholder="Respuesta (opcional)"
                  [id]="'respuesta-' + request.id"
                ></textarea>
                <button type="submit" class="btn btn-primary">Marcar atendida</button>
              </form>
            } @else if (request.respuesta) {
              <p class="text-muted">Respuesta: {{ request.respuesta }}</p>
            }
          </li>
        } @empty {
          <li>No hay solicitudes.</li>
        }
      </ul>
    } @else {
      <div class="vacio-c">
        <div class="spinner-border" role="status"><span class="visually-hidden">Cargando…</span></div>
      </div>
    }
  `,
  styles: `
    ul {
      list-style: none;
      padding: 0;
    }
    li {
      padding: var(--s-3) 0;
      border-bottom: 1px solid var(--linea);
      overflow-wrap: anywhere;
    }
    .mensaje {
      white-space: pre-wrap;
    }
    form {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: var(--s-2);
      max-width: 560px;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AdminSupport {
  private readonly api = inject(SupportApi);
  private readonly toaster = inject(Toaster);

  protected readonly reasonText = reasonText;
  protected readonly formatDate = formatDateTime;
  protected readonly requests = signal<SupportTicket[] | null>(null);

  constructor() {
    this.load();
  }

  private load(): void {
    this.api.all().subscribe({
      next: (requests) => this.requests.set(requests),
      error: (error) => this.toaster.showError(rejectionReason(error, 'No pudimos cargar las solicitudes'))
    });
  }

  protected attend(request: SupportTicket, answer: string): void {
    this.api.attend(request.id, answer.trim()).subscribe({
      next: () => this.load(),
      error: (error) => this.toaster.showError(rejectionReason(error, 'No pudimos guardar la respuesta'))
    });
  }
}
