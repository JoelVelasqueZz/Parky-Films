import { ChangeDetectionStrategy, Component, computed, input, model } from '@angular/core';

import { Card, checkCard, cvvLength, groupDigits } from '../card-validation';

@Component({
  selector: 'app-card-form',
  templateUrl: './card-form.html',
  styleUrl: './card-form.css',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class CardForm {
  readonly card = model.required<Card>();
  readonly check = input.required<ReturnType<typeof checkCard>>();

  protected readonly months = Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0'));
  protected readonly years = Array.from({ length: 11 }, (_, i) => new Date().getFullYear() + i);
  protected readonly cvvLength = computed(() => cvvLength(this.check().number.brand));

  protected setNumber(value: string): void {
    this.set('number', groupDigits(value));
  }

  protected set(field: keyof Card, value: string): void {
    this.card.update((card) => ({ ...card, [field]: value }));
  }

  protected onlyDigits(event: KeyboardEvent): void {
    if (event.key.length === 1 && !/\d/.test(event.key)) event.preventDefault();
  }
}
