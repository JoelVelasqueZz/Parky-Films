import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** La entrada: lo que se muestra en la puerta o en el bar. Lo que se ponga dentro queda en el talón */
@Component({
  selector: 'app-ticket-card',
  templateUrl: './ticket-card.html',
  styleUrl: './ticket-card.css',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class TicketCard {
  readonly heading = input.required<string>();
  readonly qr = input.required<string>();
  readonly day = input<string | null>(null);
  readonly time = input<string | null>(null);
  readonly room = input<string | null>(null);
  readonly seats = input<string[]>([]);
  readonly code = input<string | null>(null);
  readonly note = input<string | null>(null);
  readonly photo = input<string | null | undefined>(null);
}
