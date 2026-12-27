import { Component,OnInit,ChangeDetectionStrategy } from '@angular/core';
import { AuthSession } from '../../../core/auth/auth-session';
import { Toaster } from '../../../shared/toast/toaster';
import { Comments } from '../comments/comments';

@Component({
    selector: 'app-suggestions',
    templateUrl: './suggestions.html',
    changeDetection: ChangeDetectionStrategy.Eager,
    styleUrls: ['./suggestions.css'],
    imports: [Comments]
})
export class Suggestions implements OnInit {
  currentUser: any = null;

  constructor(
    private authService: AuthSession,
    private toastService: Toaster
  ) {}

  ngOnInit(): void {
    this.currentUser = this.authService.getCurrentUser();
    
    if (!this.currentUser) {
      // Si no está logueado, redirigir
      this.toastService.showWarning('Debes iniciar sesión para enviar sugerencias');
    }
  }

  /**
   * Verificar si el usuario está logueado
   */
  isLoggedIn(): boolean {
    return this.authService.isLoggedIn();
  }

  /**
   * Mostrar información sobre tipos de sugerencias
   */
  showSuggestionTypes(): void {
    const message = `💡 Tipos de sugerencias que puedes enviar:\n\n` +
                   `🐛 Reportar errores o problemas\n` +
                   `⭐ Sugerir nuevas funcionalidades\n` +
                   `🎬 Proponer mejoras en películas\n` +
                   `🍿 Ideas para el sistema de bar\n` +
                   `💰 Sugerencias para el sistema de puntos\n` +
                   `🎨 Mejoras en la interfaz\n\n` +
                   `¡Tu opinión es muy valiosa para nosotros!`;
    
    alert(message);
  }

  /**
   * Obtener el nombre del usuario actual
   */
  getCurrentUserName(): string {
    return this.currentUser?.nombre || 'Usuario';
  }
}