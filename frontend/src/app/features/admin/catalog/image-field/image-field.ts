import { ChangeDetectionStrategy, Component, input, linkedSignal, model } from '@angular/core';
import { ControlContainer, FormsModule, NgForm } from '@angular/forms';

export interface ImageExample {
  url: string;
  label: string;
  icon: string;
}

/** Dirección de una imagen, con vista previa y ejemplos. Se usa dentro de un formulario */
@Component({
  selector: 'app-image-field',
  templateUrl: './image-field.html',
  styleUrls: ['./image-field.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule],
  // Así el campo cuenta para la validez del formulario que lo contiene
  viewProviders: [{ provide: ControlContainer, useExisting: NgForm }]
})
export class ImageField {
  readonly url = model.required<string>();
  /** Texto alternativo de la vista previa */
  readonly alt = input('');
  readonly name = input.required<string>();
  readonly label = input.required<string>();
  readonly accent = input('text-primary');
  readonly placeholder = input.required<string>();
  readonly hint = input.required<string>();
  readonly emptyIcon = input('fa-image');
  readonly emptyText = input('Vista previa');
  readonly examplesTitle = input('Ejemplos:');
  readonly examples = input.required<ImageExample[]>();

  // El resultado de la carga se olvida al cambiar la dirección
  protected readonly status = linkedSignal<'loading' | 'ok' | 'error'>(() => {
    this.url();
    return 'loading';
  });
}
