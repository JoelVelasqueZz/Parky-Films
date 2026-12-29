import { ChangeDetectionStrategy, Component, inject, output, signal } from '@angular/core';

import { AccountApi, Level } from '../../account-api';

/** El nivel por visitas y, en la semana del cumpleaños, su regalo */
@Component({
  selector: 'app-level-card',
  template: `
    @if (level(); as data) {
      <h2 class="panel-titulo">Tu nivel: {{ name(data) }}</h2>
      <p>
        {{ data.visitas }} {{ data.visitas === 1 ? 'visita' : 'visitas' }} en los últimos 12 meses.
        @if (data.siguiente; as next) {
          Te {{ next.faltan === 1 ? 'falta 1' : 'faltan ' + next.faltan }} para {{ nameOf(data, next.nivel) }}.
        }
      </p>
      <ul>
        @for (item of data.niveles; track item.id) {
          <li [class.actual]="item.id === data.nivel">
            <b>{{ item.nombre }}</b>
            <span>
              desde {{ item.desde }} {{ item.desde === 1 ? 'visita' : 'visitas' }} · {{ item.regalo }} puntos de
              cumpleaños
            </span>
          </li>
        }
      </ul>
      @if (data.regalo) {
        <p class="regalo" role="status">Este año ya recibiste {{ data.regalo }} puntos por tu cumpleaños.</p>
      } @else {
        <p class="nota">
          Para el regalo, guarda tu fecha de nacimiento al menos 30 días antes y entra aquí el día de tu cumpleaños o
          los 6 siguientes.
        </p>
      }
    }
  `,
  styleUrl: '../panel.css',
  styles: `
    :host {
      display: block;
    }
    ul {
      list-style: none;
      padding: 0;
    }
    li {
      display: flex;
      flex-wrap: wrap;
      gap: 0 var(--s-2);
      padding: var(--s-2) 0;
      border-bottom: 1px solid var(--linea);
      color: var(--niebla);
    }
    .actual {
      color: var(--tinta);
    }
    .actual b::after {
      content: ' (el tuyo)';
      font-weight: 400;
    }
    .regalo {
      color: var(--ok);
      margin: 0;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class LevelCard {
  private readonly api = inject(AccountApi);

  protected readonly level = signal<Level | null>(null);
  /** Pudo entrar el regalo: el saldo de la página se vuelve a pedir */
  readonly loaded = output<void>();

  constructor() {
    this.api.level().subscribe({
      next: (level) => {
        this.level.set(level);
        this.loaded.emit();
      },
      error: (error) => console.error('Error al cargar el nivel:', error)
    });
  }

  protected name(data: Level): string {
    return data.nivel ? this.nameOf(data, data.nivel) : 'todavía ninguno';
  }

  protected nameOf(data: Level, id: string): string {
    return data.niveles.find((item) => item.id === id)?.nombre ?? id;
  }
}
