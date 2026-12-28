import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { HoldStore } from '../hold-store';

export type PurchaseStep = 'eleccion' | 'carrito' | 'pago';

/** En qué paso va la compra. A los anteriores se puede volver sin perder los asientos */
@Component({
  selector: 'app-purchase-steps',
  template: `
    <nav aria-label="Pasos de la compra">
      <ol>
        @for (step of steps(); track step.id) {
          <li [class.hecho]="step.done" [class.actual]="step.id === current()">
            @if (step.done) {
              <a [routerLink]="step.path">{{ step.label }}</a>
            } @else {
              <span [attr.aria-current]="step.id === current() ? 'step' : null">{{ step.label }}</span>
            }
          </li>
        }
      </ol>
    </nav>
  `,
  styleUrl: './purchase-steps.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink]
})
export class PurchaseSteps {
  readonly current = input.required<PurchaseStep>();
  private holds = inject(HoldStore);

  protected readonly steps = computed(() => {
    const showtime = this.holds.hold()?.funcion;
    // Se puede comprar solo del bar: entonces el primer paso es ese
    const first =
      showtime || this.current() === 'eleccion'
        ? { label: 'Asientos', path: showtime ? ['/seat-selection', showtime.peliculaId, showtime.id] : [] }
        : { label: 'Bar', path: ['/bar'] };
    const steps = [
      { id: 'eleccion', ...first },
      { id: 'carrito', label: 'Carrito', path: ['/cart'] },
      { id: 'pago', label: 'Pago', path: ['/checkout'] }
    ];
    const position = steps.findIndex((step) => step.id === this.current());
    return steps.map((step, index) => ({ ...step, done: index < position }));
  });
}
