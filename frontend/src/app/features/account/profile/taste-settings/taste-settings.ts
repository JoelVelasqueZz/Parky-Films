import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { forkJoin } from 'rxjs';

import { rejectionReason } from '../../../../core/http/api-error';
import { Toaster } from '../../../../shared/toast/toaster';
import { CatalogItem, ShowtimeApi } from '../../../booking/showtime-api';
import { MovieApi } from '../../../movies/movie-api';
import { AccountApi } from '../../account-api';

/** Géneros y formato favoritos. Se guardan en la cuenta: la app los comparte */
@Component({
  selector: 'app-taste-settings',
  templateUrl: './taste-settings.html',
  styleUrls: ['../panel.css', './taste-settings.css'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class TasteSettings {
  private readonly api = inject(AccountApi);
  private readonly toaster = inject(Toaster);

  protected readonly genres = signal<string[]>([]);
  protected readonly formats = signal<CatalogItem[]>([]);
  protected readonly chosen = signal<string[]>([]);
  protected readonly format = signal<string | null>(null);
  protected readonly saving = signal(false);
  protected readonly problem = signal('');

  constructor() {
    forkJoin({
      account: this.api.get(),
      movies: inject(MovieApi).getAll(),
      catalog: inject(ShowtimeApi).getCatalog()
    }).subscribe({
      next: ({ account, movies, catalog }) => {
        const { generos, formato } = account.preferencias;
        // Uno elegido que hoy no está en cartelera sigue a la vista: si no, no se podría quitar
        this.genres.set(
          [...new Set([...movies.map((movie) => movie.genero), ...generos])].sort((a, b) => a.localeCompare(b))
        );
        this.formats.set(catalog.formatos);
        this.chosen.set(generos);
        this.format.set(formato);
      },
      error: () => this.problem.set('No pudimos cargar tus gustos. Vuelve a entrar en la sección.')
    });
  }

  protected toggle(genre: string): void {
    this.chosen.update((list) => (list.includes(genre) ? list.filter((name) => name !== genre) : [...list, genre]));
  }

  protected save(): void {
    if (this.saving()) return;
    this.saving.set(true);
    this.problem.set('');
    this.api.setTastes({ generos: this.chosen(), formato: this.format() }).subscribe({
      next: () => {
        this.saving.set(false);
        this.toaster.showSuccess('Gustos guardados');
      },
      error: (error) => {
        this.saving.set(false);
        this.problem.set(rejectionReason(error, 'No pudimos guardar tus gustos'));
      }
    });
  }
}
