import { Component, OnInit, ChangeDetectionStrategy, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AuthSession } from '../../../core/auth/auth-session';
import { Toaster } from '../../../shared/toast/toaster';

@Component({
  selector: 'app-oauth-callback',
  template: `
    <main class="container py-5 aviso">
      @if (procesando) {
        <h1>Entrando con Google…</h1>
        <p aria-busy="true">Un momento.</p>
      }

      @if (contrasenaAnulada) {
        <h1>Enlazamos tu cuenta con Google</h1>
        <p>Ya tenías una cuenta con este correo. Tus compras y tus puntos siguen ahí.</p>
        <div class="alert alert-warning" role="alert">
          Tu contraseña anterior dejó de servir y cerramos las sesiones que tenías abiertas. Desde ahora entras con
          Google. Si también quieres usar una contraseña, crea una nueva desde Mi perfil.
        </div>
        <button type="button" class="btn btn-primary" (click)="continuar()">Entendido, continuar</button>
      }

      @if (mensajeError) {
        <h1>No pudimos iniciar tu sesión</h1>
        <div class="alert alert-danger" role="alert">{{ mensajeError }}</div>
        <a class="btn btn-primary" [routerLink]="['/login']">Volver a iniciar sesión</a>
      }
    </main>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [
    `
      .aviso {
        max-width: 36rem;
      }
    `
  ],
  imports: [RouterLink]
})
export class OAuthCallback implements OnInit {
  private router = inject(Router);
  private authService = inject(AuthSession);
  private toastService = inject(Toaster);

  procesando = true;
  contrasenaAnulada = false;
  mensajeError = '';

  ngOnInit(): void {
    this.authService.completarGoogle().subscribe({
      next: ({ contrasenaAnulada }) => {
        this.procesando = false;
        this.contrasenaAnulada = contrasenaAnulada;
        // El aviso se queda hasta que la persona lo cierre
        if (!contrasenaAnulada) {
          this.toastService.showSuccess(`¡Hola, ${this.authService.getCurrentUserName()}!`);
          this.continuar();
        }
      },
      error: (error: Error) => {
        this.procesando = false;
        this.mensajeError = error.message;
      }
    });
  }

  continuar(): void {
    const destino = localStorage.getItem('redirectUrl') || (this.authService.isAdmin() ? '/admin' : '/home');
    localStorage.removeItem('redirectUrl');
    this.router.navigateByUrl(destino);
  }
}
