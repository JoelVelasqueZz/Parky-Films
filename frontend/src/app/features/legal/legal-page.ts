import { ChangeDetectionStrategy, Component, Injector, afterNextRender, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';

import { Legal, LegalApi, LegalDocument } from './legal-api';

/** Los términos o la política de privacidad, con el mismo texto que muestra la app del teléfono */
@Component({
  selector: 'app-legal-page',
  template: `
    <article class="pagina legal">
      @if (document(); as doc) {
        <h1>{{ doc.titulo }}</h1>
        <p class="version">Versión del {{ version() }}</p>
        @for (section of doc.secciones; track section.titulo) {
          <section [id]="section.id || null">
            <h2>{{ section.titulo }}</h2>
            @for (paragraph of section.parrafos; track $index) {
              <p>{{ paragraph }}</p>
            }
          </section>
        }
      } @else if (failed()) {
        <p class="alert alert-danger" role="alert">No pudimos cargar el texto. Recarga la página.</p>
      } @else {
        <div class="vacio-c">
          <div class="spinner-border" role="status"><span class="visually-hidden">Cargando…</span></div>
        </div>
      }
    </article>
  `,
  styles: `
    .legal {
      max-width: 760px;
    }
    h2 {
      font-size: var(--t-1);
      margin-top: var(--s-4);
    }
    section {
      scroll-margin-top: 90px;
    }
    .version {
      color: var(--niebla);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class LegalPage {
  private readonly route = inject(ActivatedRoute);

  protected readonly document = signal<LegalDocument | null>(null);
  protected readonly version = signal('');
  protected readonly failed = signal(false);

  constructor() {
    const injector = inject(Injector);
    const which: keyof Pick<Legal, 'terminos' | 'privacidad'> = this.route.snapshot.data['documento'];
    inject(LegalApi)
      .get()
      .subscribe({
        next: (legal) => {
          this.version.set(legal.version);
          this.document.set(legal[which]);
          // El texto llega después de navegar: el apartado pedido («Cookies») se busca cuando ya está
          const fragment = this.route.snapshot.fragment;
          if (fragment) afterNextRender(() => window.document.getElementById(fragment)?.scrollIntoView(), { injector });
        },
        error: () => this.failed.set(true)
      });
  }
}
