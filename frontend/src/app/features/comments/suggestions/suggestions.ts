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

  protected explain(): void {
    alert(
      `💡 Tipos de sugerencias que puedes enviar:\n\n` +
        `🐛 Reportar errores o problemas\n` +
        `⭐ Sugerir nuevas funcionalidades\n` +
        `🎬 Proponer mejoras en películas\n` +
        `🍿 Ideas para el sistema de bar\n` +
        `💰 Sugerencias para el sistema de puntos\n` +
        `🎨 Mejoras en la interfaz\n\n` +
        `¡Tu opinión es muy valiosa para nosotros!`
    );
  }
}
