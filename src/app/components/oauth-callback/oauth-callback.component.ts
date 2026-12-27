import { Component, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { ToastService } from '../../services/toast.service';

@Component({
  selector: 'app-oauth-callback',
  standalone: false,
  template: `
    <main class="container py-5 aviso">
      <ng-container *ngIf="procesando">
        <h1>Entrando con Google…</h1>
        <p aria-busy="true">Un momento.</p>
      </ng-container>

      <ng-container *ngIf="contrasenaAnulada">
        <h1>Enlazamos tu cuenta con Google</h1>
        <p>Ya tenías una cuenta con este correo. Tus compras y tus puntos siguen ahí.</p>
        <div class="alert alert-warning" role="alert">
          Tu contraseña anterior dejó de servir y cerramos las sesiones que tenías abiertas.
          Desde ahora entras con Google. Si también quieres usar una contraseña, crea una nueva desde Mi perfil.
        </div>
        <button type="button" class="btn btn-primary" (click)="continuar()">Entendido, continuar</button>
      </ng-container>

      <ng-container *ngIf="mensajeError">
        <h1>No pudimos iniciar tu sesión</h1>
        <div class="alert alert-danger" role="alert">{{ mensajeError }}</div>
        <a class="btn btn-primary" [routerLink]="['/login']">Volver a iniciar sesión</a>
      </ng-container>
    </main>
  `,
  styles: [`.aviso { max-width: 36rem; }`]
})
export class OAuthCallbackComponent implements OnInit {
  procesando = true;
  contrasenaAnulada = false;
  mensajeError = '';

  constructor(
    private router: Router,
    private authService: AuthService,
    private toastService: ToastService
  ) {}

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
