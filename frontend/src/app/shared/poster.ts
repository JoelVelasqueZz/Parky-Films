import { Directive, ElementRef, inject } from '@angular/core';

/** Si un póster o una foto no carga, muestra la marca en vez del icono de imagen rota. */
@Directive({ selector: 'img.poster, img[appImagen]', host: { '(error)': 'reserva()', '(load)': 'cargo()' } })
export class ImageFallback {
  private el = inject<ElementRef<HTMLImageElement>>(ElementRef);

  reserva(): void {
    const img = this.el.nativeElement;
    // La foto puede cambiar después de haber fallado otra: solo se detiene si falla la propia marca
    if (img.src.endsWith('parky.svg')) return;
    img.classList.add('sin-imagen');
    img.src = 'parky.svg';
  }

  cargo(): void {
    const img = this.el.nativeElement;
    if (!img.src.endsWith('parky.svg')) img.classList.remove('sin-imagen');
  }
}

/**
 * Al pulsar una película, marca su póster para que viaje hasta la ficha
 * (la ficha usa el mismo view-transition-name). Sin soporte del navegador no pasa nada.
 */
@Directive({ selector: '[appViajaPoster]', host: { '(click)': 'marcar()' } })
export class PosterTransition {
  private el = inject<ElementRef<HTMLElement>>(ElementRef);

  marcar(): void {
    const img = this.el.nativeElement.querySelector<HTMLElement>('img.poster');
    if (img) img.style.setProperty('view-transition-name', 'poster');
  }
}
