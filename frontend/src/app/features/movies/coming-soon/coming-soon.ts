import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';

import { AuthSession } from '../../../core/auth/auth-session';
import { dateOnly, daysUntil } from '../../../shared/dates';
import { ImageFallback, PosterTransition } from '../../../shared/poster';
import { PosterTint } from '../../../shared/poster-tint';
import { ComingSoonApi, ComingSoonMovie } from '../coming-soon-api';

interface Month {
  label: string;
  name: string;
  year: string;
  movies: ComingSoonMovie[];
}

@Component({
  selector: 'app-coming-soon',
  templateUrl: './coming-soon.html',
  styleUrl: './coming-soon.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PosterTint, PosterTransition, ImageFallback, RouterLink]
})
export class ComingSoon {
  protected readonly auth = inject(AuthSession);
  private readonly loaded = toSignal(inject(ComingSoonApi).getAll(), { initialValue: [] });

  protected readonly movies = computed(() =>
    [...this.loaded()].sort((a, b) => a.fechaEstreno.localeCompare(b.fechaEstreno))
  );

  /** El más cercano se destaca arriba; los demás van por mes */
  protected readonly next = computed(() => this.movies().find((movie) => daysUntil(movie.fechaEstreno) >= 0) ?? null);

  protected readonly months = computed(() => {
    const months: Month[] = [];
    for (const movie of this.movies().filter((movie) => movie !== this.next())) {
      const text = dateOnly(movie.fechaEstreno).toLocaleDateString('es-ES', { month: 'long', year: 'numeric' });
      const label = text.charAt(0).toUpperCase() + text.slice(1);
      let month = months.at(-1);
      if (month?.label !== label) {
        // «Enero de 2027» se muestra en dos partes: nombre y año
        const [name, , year = ''] = label.split(' ');
        month = { label, name, year, movies: [] };
        months.push(month);
      }
      month.movies.push(movie);
    }
    return months;
  });

  protected longDate(date: string): string {
    return dateOnly(date).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
  }

  protected dayOfMonth(date: string): number {
    return dateOnly(date).getDate();
  }

  protected weekday(date: string): string {
    return dateOnly(date).toLocaleDateString('es-ES', { weekday: 'short' }).replace('.', '');
  }

  protected countdown(date: string): string {
    const days = daysUntil(date);
    if (days <= 0) return 'Se estrena hoy';
    return days === 1 ? 'Se estrena mañana' : `Faltan ${days} días`;
  }
}
