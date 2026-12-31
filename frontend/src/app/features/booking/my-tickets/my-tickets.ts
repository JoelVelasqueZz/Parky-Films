import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';

import { Toaster } from '../../../shared/toast/toaster';
import { TicketCard } from '../ticket-card/ticket-card';
import { downloadTicket } from '../ticket-image';
import { TicketStore, UpcomingTicket, shortDate } from '../ticket-store';

/** Los boletos de las próximas funciones, dentro del perfil */
@Component({
  selector: 'app-my-tickets',
  templateUrl: './my-tickets.html',
  styleUrl: './my-tickets.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, TicketCard]
})
export class MyTickets {
  protected readonly store = inject(TicketStore);
  private toaster = inject(Toaster);
  protected readonly shortDate = shortDate;

  protected async download(ticket: UpcomingTicket): Promise<void> {
    try {
      await downloadTicket({
        titulo: ticket.peliculaTitulo,
        // Con el día de la semana y no «Hoy»: la imagen se abre después
        cuando: `${shortDate(ticket.fecha, false)} · ${ticket.hora}`,
        sala: ticket.sala,
        asientos: ticket.asientos,
        codigo: ticket.codigoEntrada,
        qr: ticket.codigoQr
      });
    } catch (error) {
      console.error('Error al descargar la entrada:', error);
      this.toaster.showError('No se pudo descargar la entrada. Puedes hacer una captura de pantalla.');
    }
  }
}
