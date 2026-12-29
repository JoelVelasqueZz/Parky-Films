import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { dateOnly, formatDateTime } from '../../../shared/dates';
import { BarOrderItem, OrderDetails } from '../order-api';
import { STATUS_CLASS, STATUS_TEXT, methodText, refundText } from '../order-labels';
import { ScheduleChange } from '../schedule-change/schedule-change';
import { ticketLabel } from '../tickets';

/** Una compra guardada: sirve al terminar de pagar y en Mis compras */
@Component({
  selector: 'app-order-detail',
  templateUrl: './order-detail.html',
  styleUrl: './order-detail.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CurrencyPipe, ScheduleChange]
})
export class OrderDetail {
  readonly order = input.required<OrderDetails>();
  /** La compra cambió desde aquí */
  readonly changed = output<void>();

  protected readonly statusText = STATUS_TEXT;
  protected readonly statusClass = STATUS_CLASS;
  protected readonly methodText = methodText;
  protected readonly refundText = refundText;
  protected readonly ticketLabel = ticketLabel;
  protected readonly formatDate = formatDateTime;

  protected showtimeDate(date: string | null): string {
    if (!date) return 'Fecha no disponible';
    return dateOnly(date).toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric' });
  }

  protected options({ tamanoSeleccionado, extrasSeleccionados, notas }: BarOrderItem): string {
    return [
      tamanoSeleccionado?.nombre,
      ...(extrasSeleccionados ?? []).map((extra) => extra.nombre),
      notas && `Nota: ${notas}`
    ]
      .filter(Boolean)
      .join(', ');
  }
}
