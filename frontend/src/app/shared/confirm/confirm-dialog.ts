import { ChangeDetectionStrategy, Component, ElementRef, afterRenderEffect, inject, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs';

import { Confirmer } from './confirmer';

@Component({
  selector: 'app-confirm-dialog',
  templateUrl: './confirm-dialog.html',
  styleUrl: './confirm-dialog.css',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ConfirmDialog {
  protected readonly confirmer = inject(Confirmer);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  constructor() {
    // Después de pintar la pregunta, para que el foco vaya al botón de no hacer nada
    afterRenderEffect(() => {
      const dialog = this.dialog().nativeElement;
      if (this.confirmer.question()) {
        if (!dialog.open) dialog.showModal();
      } else {
        dialog.close();
      }
    });

    // Con el botón Atrás del navegador la pregunta deja de tener sentido
    inject(Router)
      .events.pipe(
        filter((event) => event instanceof NavigationEnd),
        takeUntilDestroyed()
      )
      .subscribe(() => this.confirmer.answer(false));
  }

  /** La tecla Escape equivale a no confirmar */
  protected dismiss(event: Event): void {
    event.preventDefault();
    this.confirmer.answer(false);
  }
}
