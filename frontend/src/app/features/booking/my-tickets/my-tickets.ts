import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';

import { TicketStore, shortDay } from '../ticket-store';
import { dateOnly } from '../../../shared/dates';

/** Los boletos de las próximas funciones, listos para mostrar en la entrada */
@Component({
  selector: 'app-my-tickets',
  templateUrl: './my-tickets.html',
  styleUrl: './my-tickets.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink]
})
export class MyTickets {
  protected readonly store = inject(TicketStore);

  protected when(date: string): string {
    const day = dateOnly(date).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
    return `${shortDay(date)} ${day}`;
  }
}
