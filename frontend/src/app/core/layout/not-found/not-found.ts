import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';

/** Una dirección que no existe */
@Component({
  selector: 'app-not-found',
  template: `
    <div class="pagina">
      <article class="talon">
        <p class="numero" aria-hidden="true">404</p>
        <div>
          <h1>Esta función no existe</h1>
          <p>La dirección está mal escrita o la página ya no está en cartelera.</p>
          <a class="btn btn-primary" routerLink="/movies">Ver la cartelera</a>
        </div>
      </article>
    </div>
  `,
  styleUrl: './not-found.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink]
})
export class NotFound {}
