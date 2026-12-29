import { ChangeDetectionStrategy, Component, inject, input, linkedSignal, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { toSignal } from '@angular/core/rxjs-interop';

import { Toaster } from '../../../../shared/toast/toaster';
import { ShowtimeApi } from '../../../booking/showtime-api';
import { Movie, MovieApi } from '../../../movies/movie-api';
import { GENRES } from '../../catalog/genres';
import { ImageExample, ImageField } from '../../catalog/image-field/image-field';

/** Lo que se está editando: `movie` es null al crear una película */
export interface MovieDraft {
  movie: Movie | null;
}

const STUDIOS = [
  'Disney',
  'Marvel',
  'Warner',
  'Universal',
  'Paramount',
  'Sony',
  'Lionsgate',
  'Netflix',
  'Amazon',
  'Apple',
  'Blumhouse'
].map((name) => ({ name, logo: `assets/studios/${name.toLowerCase()}.png` }));

function emptyMovie(): Movie {
  return {
    titulo: '',
    sinopsis: '',
    poster: '',
    fechaEstreno: '',
    estudio: '',
    genero: '',
    anio: new Date().getFullYear(),
    duracion: '',
    rating: 0,
    director: '',
    trailer: '',
    clasificacion: null
  };
}

/** Alta y edición de una película */
@Component({
  selector: 'app-movie-form',
  templateUrl: './movie-form.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, ImageField]
})
export class MovieForm {
  private readonly movieApi = inject(MovieApi);
  private readonly toaster = inject(Toaster);
  protected readonly catalog = toSignal(inject(ShowtimeApi).getCatalog());

  readonly draft = input.required<MovieDraft>();
  readonly busy = input(false);
  readonly saved = output<Movie>();
  readonly closed = output<void>();

  protected readonly movie = linkedSignal<Movie>(() => ({ ...(this.draft().movie ?? emptyMovie()) }));
  protected readonly errors = signal<string[]>([]);

  protected readonly genres = GENRES;
  protected readonly studios = STUDIOS;
  protected readonly maxYear = new Date().getFullYear() + 5;
  protected readonly posterExamples: ImageExample[] = [
    { url: 'assets/movies/moana.jpg', label: 'Moana', icon: 'fas fa-folder' },
    { url: 'assets/movies/dune.png', label: 'Dune', icon: 'fas fa-folder' }
  ];

  protected setPoster(poster: string): void {
    this.movie.update((movie) => ({ ...movie, poster }));
  }

  protected save(): void {
    const { valid, errors } = this.movieApi.validate(this.movie());
    this.errors.set(errors);

    if (!valid) {
      this.toaster.showError('Por favor corrige los errores en el formulario');
      return;
    }
    this.saved.emit(this.movie());
  }
}
