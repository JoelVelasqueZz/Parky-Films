import { ChangeDetectionStrategy, Component, computed, input, OnInit, output } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';

import { today } from '../../../../shared/dates';
import { formatShowtimeDate, Showtime } from '../../../booking/showtime-api';

export type ChangeKind = 'reschedule' | 'cancel';
export interface ShowtimeChangeData {
  motivo: string;
  fecha: string;
  hora: string;
  sala: string;
}

const ROOMS = ['Sala 1', 'Sala 2', 'Sala 3', 'Sala 4', 'Sala 5', 'Sala 6', 'Sala IMAX', 'Sala Premium', 'Sala VIP'];

/** Mover o cancelar una función: pide el motivo, que leerá quien ya compró */
@Component({
  selector: 'app-showtime-change',
  templateUrl: './showtime-change.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule]
})
export class ShowtimeChange implements OnInit {
  readonly showtime = input.required<Showtime>();
  readonly kind = input.required<ChangeKind>();
  readonly submitting = input(false);
  readonly saved = output<ShowtimeChangeData>();
  readonly cancelled = output<void>();

  protected readonly rooms = ROOMS;
  protected readonly minDate = today();
  protected readonly moving = computed(() => this.kind() === 'reschedule');
  protected readonly when = computed(() => {
    const { fecha, hora, sala } = this.showtime();
    return `${formatShowtimeDate(fecha)} a las ${hora} en ${sala}`;
  });

  protected readonly form = new FormGroup({
    fecha: new FormControl('', { nonNullable: true }),
    hora: new FormControl('', { nonNullable: true }),
    sala: new FormControl('', { nonNullable: true }),
    motivo: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(255)] })
  });

  ngOnInit(): void {
    const { fecha, hora, sala } = this.showtime();
    this.form.patchValue({ fecha, hora: hora.slice(0, 5), sala });
  }

  protected submit(): void {
    this.form.markAllAsTouched();
    if (this.form.valid && this.form.controls.motivo.value.trim()) this.saved.emit(this.form.getRawValue());
  }
}
