import { ChangeDetectionStrategy, Component, OnInit, inject } from '@angular/core';
import { RouterLink } from '@angular/router';

import { AuthSession } from '../../../core/auth/auth-session';
import { Toaster } from '../../../shared/toast/toaster';
import { Comments } from '../comments/comments';

@Component({
  selector: 'app-suggestions',
  templateUrl: './suggestions.html',
  styleUrl: './suggestions.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Comments, RouterLink]
})
export class Suggestions implements OnInit {
  private toaster = inject(Toaster);
  protected readonly auth = inject(AuthSession);

  ngOnInit(): void {
    if (!this.auth.user()) this.toaster.showWarning('Debes iniciar sesión para enviar sugerencias');
  }
}
