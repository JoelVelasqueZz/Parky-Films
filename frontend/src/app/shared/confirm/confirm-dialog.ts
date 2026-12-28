import { ChangeDetectionStrategy, Component, ElementRef, effect, inject, viewChild } from '@angular/core';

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
    effect(() => {
      const dialog = this.dialog().nativeElement;
      if (this.confirmer.question()) {
        if (!dialog.open) dialog.showModal();
      } else {
        dialog.close();
      }
    });
  }

  /** La tecla Escape equivale a no confirmar */
  protected dismiss(event: Event): void {
    event.preventDefault();
    this.confirmer.answer(false);
  }
}
