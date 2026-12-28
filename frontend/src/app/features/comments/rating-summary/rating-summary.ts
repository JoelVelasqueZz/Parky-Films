import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { RevealOnView } from '../../../shared/motion';
import { CommentStats } from '../comment-api';

/** Nota media de una película y reparto de sus puntuaciones */
@Component({
  selector: 'app-rating-summary',
  templateUrl: './rating-summary.html',
  styleUrls: ['../comments-shared.css', './rating-summary.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RevealOnView]
})
export class RatingSummary {
  readonly stats = input.required<CommentStats>();

  protected readonly breakdown = computed(() => {
    const { distribucionPuntuaciones: counts, totalComentarios: total } = this.stats();
    return ([5, 4, 3, 2, 1] as const).map((stars) => {
      const count = counts[`estrellas${stars}`];
      return { stars, count, percent: total > 0 ? (count / total) * 100 : 0 };
    });
  });
}
