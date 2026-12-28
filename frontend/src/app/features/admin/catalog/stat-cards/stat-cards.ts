import { ChangeDetectionStrategy, Component, input } from '@angular/core';

export interface Stat {
  label: string;
  value: number;
  icon: string;
  /** Color de fondo de la tarjeta */
  style: string;
}

/** Las cuatro cifras que encabezan una sección */
@Component({
  selector: 'app-stat-cards',
  template: `
    <div class="row mb-4 g-3">
      @for (stat of stats(); track stat.label) {
        <div class="col-lg-3 col-md-6">
          <div class="card stat-card h-100 border-0 shadow" [class]="stat.style">
            <div class="card-body">
              <div class="d-flex justify-content-between align-items-center">
                <div>
                  <div class="stat-number">{{ stat.value }}</div>
                  <div class="stat-label">{{ stat.label }}</div>
                </div>
                <div class="stat-icon">
                  <i [class]="stat.icon + ' fa-2x'"></i>
                </div>
              </div>
            </div>
          </div>
        </div>
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class StatCards {
  readonly stats = input.required<Stat[]>();
}
