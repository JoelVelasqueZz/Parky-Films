import { Component, OnInit, ChangeDetectionStrategy, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AuthSession, HOME_BY_ROLE } from '../../../core/auth/auth-session';
import { Toaster } from '../../../shared/toast/toaster';

@Component({
  selector: 'app-oauth-callback',
  template: `
    <main class="container py-5 aviso">
      @if (processing()) {
        <h1>Entrando con Google…</h1>
        <p aria-busy="true">Un momento.</p>
      }

      @if (passwordRemoved()) {
        <h1>Enlazamos tu cuenta con Google</h1>
        <p>Ya tenías una cuenta con este correo. Tus compras y tus puntos siguen ahí.</p>
        <div class="alert alert-warning" role="alert">
          Tu contraseña anterior dejó de servir y cerramos las sesiones que tenías abiertas. Desde ahora entras con
          Google. Si también quieres usar una contraseña, crea una nueva desde Mi perfil.
        </div>
        <button type="button" class="btn btn-primary" (click)="proceed()">Entendido, continuar</button>
      }

      @if (errorText()) {
        <h1>No pudimos iniciar tu sesión</h1>
        <div class="alert alert-danger" role="alert">{{ errorText() }}</div>
        <a class="btn btn-primary" [routerLink]="['/login']">Volver a iniciar sesión</a>
      }
    </main>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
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
  private auth = inject(AuthSession);
  private toaster = inject(Toaster);

  protected readonly processing = signal(true);
  protected readonly passwordRemoved = signal(false);
  protected readonly errorText = signal('');

  ngOnInit(): void {
    this.auth.completeGoogle().subscribe({
      next: ({ contrasenaAnulada }) => {
        this.processing.set(false);
        this.passwordRemoved.set(contrasenaAnulada);
        // El aviso se queda hasta que la persona lo cierre
        if (!contrasenaAnulada) {
          this.toaster.showSuccess(`¡Hola, ${this.auth.userName()}!`);
          this.proceed();
        }
      },
      error: (error: Error) => {
        this.processing.set(false);
        this.errorText.set(error.message);
      }
    });
  }

  protected proceed(): void {
    const destination = localStorage.getItem('redirectUrl') || HOME_BY_ROLE[this.auth.user()?.role ?? 'cliente'];
    localStorage.removeItem('redirectUrl');
    this.router.navigateByUrl(destination);
  }
}
