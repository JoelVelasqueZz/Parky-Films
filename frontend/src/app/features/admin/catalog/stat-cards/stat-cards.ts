import { ChangeDetectionStrategy, Component, input } from '@angular/core';

export interface Stat {
  label: string;
  value: number | string;
}

/** Las cifras que encabezan una sección, en una sola franja como en el resto de la web */
@Component({
  selector: 'app-stat-cards',
  template: `
    <div class="cifras-c">
      @for (stat of stats(); track stat.label) {
        <div class="cifra-c">
          <b>{{ stat.value }}</b><span>{{ stat.label }}</span>
        </div>
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class StatCards {
  readonly stats = input.required<Stat[]>();
}
