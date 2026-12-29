import { ChangeDetectionStrategy, Component, inject, input, output, signal } from '@angular/core';

import { rejectionReason } from '../../../core/http/api-error';
import { Confirmer } from '../../../shared/confirm/confirmer';
import { dateOnly } from '../../../shared/dates';
import { Toaster } from '../../../shared/toast/toaster';
import { OrderApi, OrderDetails, ScheduleSlot } from '../order-api';

/** El cine movió la función: quien compró elige el horario nuevo o su dinero */
@Component({
  selector: 'app-schedule-change',
  template: `
    @if (order().cambio; as change) {
      <div class="aviso-cambio" role="status">
        <h3><i class="fas fa-clock-rotate-left" aria-hidden="true"></i> El cine movió tu función</h3>
        <p>
          Antes: <s>{{ slot(change.antes) }}</s>
        </p>
        <p>
          Ahora: <b>{{ slot(change.despues) }}</b>
        </p>
        <p>Motivo: {{ change.motivo }}</p>
        <p class="nota">
          Tu entrada sigue valiendo. Si no te sirve, puedes pedir el reembolso total hasta que empiece.
        </p>
        <div class="chips">
          <button type="button" class="btn btn-primary btn-sm" (click)="accept()" [disabled]="busy()">
            Me sirve el nuevo horario
          </button>
          <button type="button" class="btn btn-outline-danger btn-sm" (click)="refund()" [disabled]="busy()">
            Pedir el reembolso
          </button>
        </div>
      </div>
    }
  `,
  styles: `
    .aviso-cambio {
      margin-bottom: var(--s-4);
      padding: var(--s-3) var(--s-4);
      border: 2px dashed var(--marquesina-texto);
      border-radius: var(--r-panel);
      background: var(--marquesina-suave);
    }
    h3 {
      font-size: var(--t-1);
    }
    p {
      margin-bottom: var(--s-1);
    }
    .nota {
      margin-block: var(--s-2) var(--s-3);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ScheduleChange {
  private readonly orderApi = inject(OrderApi);
  private readonly confirmer = inject(Confirmer);
  private readonly toaster = inject(Toaster);

  readonly order = input.required<OrderDetails>();
  /** Ya respondió: hay que volver a leer la compra */
  readonly answered = output<void>();
  protected readonly busy = signal(false);

  protected slot({ fecha, hora, sala }: ScheduleSlot): string {
    const day = dateOnly(fecha).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
    return `${day}, ${hora}, ${sala}`;
  }

  protected accept(): void {
    this.answer('aceptar', 'Listo: tu entrada vale para el nuevo horario');
  }

  protected refund(): void {
    this.busy.set(true);
    this.orderApi.getCancellation(this.order().id).subscribe({
      next: async (preview) => {
        if (!preview.permitida) {
          this.busy.set(false);
          this.toaster.showWarning(preview.motivo ?? 'Ya no se puede pedir el reembolso');
          return;
        }
        const accepted = await this.confirmer.ask({
          title: '¿Pedir el reembolso?',
          lines: [
            `Te devolvemos $${preview.reembolso.toFixed(2)}.`,
            ...(preview.puntosDevueltos ? [`Vuelven ${preview.puntosDevueltos} puntos a tu cuenta.`] : []),
            'Tus entradas dejan de valer.'
          ],
          accept: 'Sí, devolver',
          reject: 'No'
        });
        if (accepted) this.answer('reembolso', 'Compra cancelada. Te devolvemos tu dinero.');
        else this.busy.set(false);
      },
      error: (error) => this.failed(error)
    });
  }

  private answer(response: 'aceptar' | 'reembolso', done: string): void {
    this.busy.set(true);
    this.orderApi.answerChange(this.order().id, response).subscribe({
      next: () => {
        this.busy.set(false);
        this.toaster.showSuccess(done);
        this.answered.emit();
      },
      error: (error) => this.failed(error)
    });
  }

  private failed(error: unknown): void {
    this.busy.set(false);
    this.toaster.showError(rejectionReason(error, 'No se pudo guardar tu respuesta. Inténtalo otra vez.'));
  }
}
