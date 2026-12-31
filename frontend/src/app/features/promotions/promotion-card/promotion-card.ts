import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { Promotion } from '../promotion-api';

const WEEK = [
  { letter: 'L', name: 'lunes' },
  { letter: 'M', name: 'martes' },
  { letter: 'X', name: 'miércoles' },
  { letter: 'J', name: 'jueves' },
  { letter: 'V', name: 'viernes' },
  { letter: 'S', name: 'sábado' },
  { letter: 'D', name: 'domingo' }
];

/** Un cupón: en el talón, lo que se ahorra; amarillo si vale hoy */
@Component({
  selector: 'app-promotion-card',
  templateUrl: './promotion-card.html',
  styleUrl: './promotion-card.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink]
})
export class PromotionCard {
  readonly promotion = input.required<Promotion>();

  protected readonly week = computed(() =>
    WEEK.map((day, i) => ({ ...day, on: this.promotion().dias?.includes(i + 1) ?? true }))
  );
  protected readonly days = computed(() => {
    const { dias } = this.promotion();
    if (!dias) return 'Todos los días';
    const names = dias.map((day) => WEEK[day - 1].name);
    return names.length > 2
      ? `De ${names[0]} a ${names.at(-1)}`
      : `Los ${names.map((name) => (name.endsWith('o') ? `${name}s` : name)).join(' y ')}`;
  });

  /** Dónde se usa */
  protected readonly link = computed(() => {
    const { tipo, productoId } = this.promotion();
    if (tipo === 'entradas') return ['/movies'];
    return productoId ? ['/bar', productoId] : ['/bar'];
  });
  protected readonly category = computed(() => {
    const { clave } = this.promotion();
    if (clave === 'miercoles_canguil') return { category: 'Palomitas' };
    return clave === 'combo_entrada' ? { category: 'Combos' } : null;
  });
}
