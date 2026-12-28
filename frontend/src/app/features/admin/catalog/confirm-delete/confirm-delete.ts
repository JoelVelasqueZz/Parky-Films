import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

/** Pide confirmación antes de borrar algo para siempre */
@Component({
  selector: 'app-confirm-delete',
  templateUrl: './confirm-delete.html',
  styleUrls: ['./confirm-delete.css'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ConfirmDelete {
  readonly question = input.required<string>();
  readonly detail = input.required<string>();
  readonly busy = input(false);
  readonly confirmed = output<void>();
  readonly cancelled = output<void>();
}
