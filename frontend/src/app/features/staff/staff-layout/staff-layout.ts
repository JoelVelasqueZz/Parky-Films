import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';

/** Las pantallas del personal del cine, pensadas para usarse de pie y con el teléfono */
@Component({
  selector: 'app-staff-layout',
  template: `
    <section class="pagina">
      <nav class="chips" aria-label="Personal del cine">
        <a class="chip" routerLink="/empleado" routerLinkActive="on" [routerLinkActiveOptions]="{ exact: true }">Hoy</a>
        <a class="chip" routerLink="/empleado/validar" routerLinkActive="on">Validar entradas</a>
      </nav>
      <router-outlet />
    </section>
  `,
  styles: `
    nav {
      margin-bottom: var(--s-4);
    }
    .chip {
      text-decoration: none;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, RouterLinkActive, RouterOutlet]
})
export class StaffLayout {}
