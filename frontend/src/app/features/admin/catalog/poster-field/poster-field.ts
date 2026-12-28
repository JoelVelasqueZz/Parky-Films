import { ChangeDetectionStrategy, Component, input, linkedSignal, model } from '@angular/core';
import { ControlContainer, FormsModule, NgForm } from '@angular/forms';

export interface PosterExample {
  url: string;
  label: string;
  icon: string;
}

/** Dirección del póster, con vista previa y ejemplos. Se usa dentro de un formulario */
@Component({
  selector: 'app-poster-field',
  templateUrl: './poster-field.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule],
  // Así el campo cuenta para la validez del formulario que lo contiene
  viewProviders: [{ provide: ControlContainer, useExisting: NgForm }]
})
export class PosterField {
  readonly url = model.required<string>();
  readonly title = input('');
  /** Carpeta local que se sugiere, p. ej. `assets/movies` */
  readonly folder = input.required<string>();
  readonly examples = input.required<PosterExample[]>();

  // El resultado de la carga se olvida al cambiar la dirección
  protected readonly status = linkedSignal<'loading' | 'ok' | 'error'>(() => {
    this.url();
    return 'loading';
  });
}
