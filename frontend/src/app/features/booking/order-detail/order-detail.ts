import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';

import { dateOnly, formatDateTime } from '../../../shared/dates';
import { BAR_STATE_CLASS, BAR_STATE_TEXT, PICKUP_RULE } from '../../bar/bar-order-api';
import { BarOrderItem, OrderDetails } from '../order-api';
import { STATUS_CLASS, STATUS_TEXT, methodText, refundText } from '../order-labels';
import { ScheduleChange } from '../schedule-change/schedule-change';
import { TicketCard } from '../ticket-card/ticket-card';
import { formatShowtimeDate } from '../showtime-api';
import { ticketLabel } from '../tickets';
import { Savings } from '../../promotions/savings/savings';

/** Una compra guardada: sirve al terminar de pagar y en Mis compras */
@Component({
  selector: 'app-order-detail',
  templateUrl: './order-detail.html',
  styleUrl: './order-detail.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Savings, CurrencyPipe, RouterLink, ScheduleChange, TicketCard]
})
export class OrderDetail {
  readonly order = input.required<OrderDetails>();
  /** La compra cambió desde aquí */
  readonly changed = output<void>();

  /** Los de toda la compra: el código vale para el grupo */
  protected readonly seats = computed(() =>
    // Vienen agrupados por tipo de entrada; en la entrada van en orden de sala
    this.order()
      .itemsPeliculas.flatMap((item) => item.asientosSeleccionados)
      .sort((a, b) => a.localeCompare(b, 'es', { numeric: true }))
  );
  protected readonly longDate = formatShowtimeDate;
  protected readonly statusText = STATUS_TEXT;
  protected readonly statusClass = STATUS_CLASS;
  protected readonly barStateText = BAR_STATE_TEXT;
  protected readonly barStateClass = BAR_STATE_CLASS;
  protected readonly pickupRule = PICKUP_RULE;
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
