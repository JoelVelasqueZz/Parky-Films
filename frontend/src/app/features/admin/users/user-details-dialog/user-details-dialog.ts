import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { User } from '../../../../core/auth/auth-session';
import { Avatar } from '../../../../shared/avatar/avatar';
import { formatRegistration, UserActivity } from '../user-reports';

/** Ventana con la ficha de una cuenta */
@Component({
  selector: 'app-user-details-dialog',
  templateUrl: './user-details-dialog.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Avatar]
})
export class UserDetailsDialog {
  readonly user = input<User | null>(null);
  readonly activity = input<UserActivity[number]>();

  protected readonly formatDate = formatRegistration;
}
