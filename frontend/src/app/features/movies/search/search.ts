import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { of } from 'rxjs';
import { map, switchMap, tap } from 'rxjs/operators';

import { ImageFallback, PosterTransition } from '../../../shared/poster';
import { Movie, MovieApi } from '../movie-api';

@Component({
  selector: 'app-search',
  templateUrl: './search.html',
  styleUrl: './search.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, PosterTransition, ImageFallback, DecimalPipe]
})
export class Search {
  private movieApi = inject(MovieApi);

  protected readonly term = signal('');
  protected readonly movies = signal<Movie[]>([]);

  constructor() {
    inject(ActivatedRoute)
      .params.pipe(
        map((params) => params['termino'] as string),
        tap((term) => {
          this.term.set(term);
          this.scrollToTop();
        }),
        switchMap((term) => (term.trim() ? this.movieApi.search(term) : of([]))),
        takeUntilDestroyed()
      )
      .subscribe((movies) => this.movies.set(movies));
  }

  /** Lleva el cursor al buscador de la barra */
  protected focusSearch(): void {
    const input = document.querySelector<HTMLInputElement>('input[type="search"]');
    input?.focus();
    input?.select();
  }

  protected scrollToTop(): void {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
}
