import { ChangeDetectionStrategy, Component, inject, input, linkedSignal, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

import { Toaster } from '../../../../shared/toast/toaster';
import { ComingSoonApi, ComingSoonMovie } from '../../../movies/coming-soon-api';
import { GENRES } from '../../catalog/genres';
import { ImageExample, ImageField } from '../../catalog/image-field/image-field';

/** Lo que se está editando: `release` es null al crear un estreno */
export interface ReleaseDraft {
  release: ComingSoonMovie | null;
}

const STUDIOS = [
  'Disney',
  'Marvel Studios',
  'Warner Bros',
  'Universal Pictures',
  'Paramount Pictures',
  'Sony Pictures',
  'Lionsgate',
  'Netflix',
  'Amazon Studios',
  'Apple TV+',
  'Blumhouse'
];

function emptyRelease(): ComingSoonMovie {
  return {
    titulo: '',
    sinopsis: '',
    poster: '',
    fechaEstreno: '',
    estudio: '',
    genero: '',
    director: '',
    trailer: '',
    duracion: '',
    actores: []
  };
}

/** Alta y edición de un próximo estreno */
@Component({
  selector: 'app-release-form',
  templateUrl: './release-form.html',
  styles: `
    app-image-field ::ng-deep .image-preview-container img {
      border-radius: 10px;
      border: 2px solid var(--lobby);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, ImageField]
})
export class ReleaseForm {
  private readonly comingSoonApi = inject(ComingSoonApi);
  private readonly toaster = inject(Toaster);

  readonly draft = input.required<ReleaseDraft>();
  readonly busy = input(false);
  readonly saved = output<ComingSoonMovie>();
  readonly closed = output<void>();

  protected readonly release = linkedSignal<ComingSoonMovie>(() => ({ ...(this.draft().release ?? emptyRelease()) }));
  /** El reparto se escribe separado por comas */
  protected readonly cast = linkedSignal(() => this.draft().release?.actores.join(', ') ?? '');
  protected readonly errors = signal<string[]>([]);

  protected readonly genres = GENRES;
  protected readonly studios = STUDIOS;
  protected readonly posterExamples: ImageExample[] = [
    { url: 'assets/movies/werwulf.jpg', label: 'Assets', icon: 'fas fa-folder' },
    {
      url: 'https://via.placeholder.com/300x450/28a745/ffffff?text=Próximo+Estreno',
      label: 'URL Externa',
      icon: 'fas fa-globe'
    }
  ];

  protected setPoster(poster: string): void {
    this.release.update((release) => ({ ...release, poster }));
  }

  protected save(): void {
    const { valid, errors } = this.comingSoonApi.validate(this.release());
    this.errors.set(errors);

    if (!valid) {
      this.toaster.showError('Por favor corrige los errores en el formulario');
      return;
    }
    this.saved.emit({
      ...this.release(),
      actores: this.cast()
        .split(',')
        .map((actor) => actor.trim())
        .filter(Boolean)
    });
  }
}
