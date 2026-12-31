import { ChangeDetectionStrategy, Component, DestroyRef, inject, input, OnInit, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { EMPTY, merge } from 'rxjs';
import { switchMap } from 'rxjs/operators';

import { Pricing } from '../../../booking/pricing';
import {
  LANGUAGE_LABELS,
  Language,
  Showtime,
  ShowtimeApi,
  ShowtimeData,
  SuggestedPrice
} from '../../../booking/showtime-api';
import { Movie } from '../../../movies/movie-api';
import { today } from '../../../../shared/dates';

const DEFAULT_SEATS = 50;

/** Ventana para programar o cambiar una función */
@Component({
  selector: 'app-showtime-form',
  templateUrl: './showtime-form.html',
  styleUrls: ['./showtime-form.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule]
})
export class ShowtimeForm implements OnInit {
  private readonly pricing = inject(Pricing);
  private readonly showtimeApi = inject(ShowtimeApi);
  private readonly destroyRef = inject(DestroyRef);

  /** La función que se cambia, o null si es nueva */
  readonly showtime = input<Showtime | null>(null);
  readonly movies = input.required<Movie[]>();
  /** Película fija, cuando se programa desde su ficha */
  readonly movieId = input<number | null>(null);
  readonly submitting = input(false);
  readonly saved = output<ShowtimeData>();
  readonly cancelled = output<void>();

  protected readonly rooms = [
    'Sala 1',
    'Sala 2',
    'Sala 3',
    'Sala 4',
    'Sala 5',
    'Sala 6',
    'Sala VIP',
    'Sala IMAX',
    'Sala Premium'
  ];
  protected readonly formats = ['2D', '3D', 'IMAX', '4DX', 'ScreenX'];
  protected readonly minDate = today();
  protected readonly languages = Object.entries(LANGUAGE_LABELS) as [Language, string][];
  /** Lo que el servidor propone cobrar, al crear una función */
  protected readonly suggested = signal<SuggestedPrice | null>(null);

  protected readonly form = new FormGroup({
    peliculaId: new FormControl<number | null>(null, Validators.required),
    fecha: new FormControl('', { nonNullable: true, validators: Validators.required }),
    hora: new FormControl('', { nonNullable: true, validators: Validators.required }),
    sala: new FormControl('', { nonNullable: true, validators: Validators.required }),
    precio: new FormControl<number | null>(null, [Validators.required, Validators.min(0.5)]),
    formato: new FormControl('2D', { nonNullable: true, validators: Validators.required }),
    idioma: new FormControl<Language>('doblada', { nonNullable: true, validators: Validators.required }),
    asientosDisponibles: new FormControl<number | null>(DEFAULT_SEATS, [
      Validators.required,
      Validators.min(1),
      Validators.max(100)
    ])
  });

  ngOnInit(): void {
    const movieId = this.movieId();
    const showtime = this.showtime();

    this.form.patchValue(showtime ?? { peliculaId: movieId, precio: this.pricing.rates().precioEntradaBase });
    if (movieId) this.form.controls.peliculaId.disable();
    if (!showtime) this.suggestPrices();
    // Una función agotada tiene 0 asientos libres y se puede editar igual
    if (showtime) {
      this.form.controls.asientosDisponibles.setValidators([
        Validators.required,
        Validators.min(0),
        Validators.max(100)
      ]);
      this.form.controls.asientosDisponibles.updateValueAndValidity();
    }
  }

  /** Al elegir fecha o formato se propone el precio, mientras no se haya escrito otro */
  private suggestPrices(): void {
    const { fecha, formato, precio } = this.form.controls;
    merge(fecha.valueChanges, formato.valueChanges)
      .pipe(
        switchMap(() => (fecha.value ? this.showtimeApi.getPrice(fecha.value, formato.value) : EMPTY)),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe((suggested) => {
        this.suggested.set(suggested);
        if (suggested && precio.pristine) precio.setValue(suggested.precio);
      });
  }

  protected invalid(field: keyof typeof this.form.controls): boolean {
    const control = this.form.controls[field];
    return control.invalid && (control.dirty || control.touched);
  }

  protected errorFor(field: keyof typeof this.form.controls): string {
    const errors = this.form.controls[field].errors;
    if (errors?.['required']) return `${field} es requerido`;
    if (errors?.['min']) return `${field} debe ser al menos ${errors['min'].min}`;
    if (errors?.['max']) return `${field} debe ser menor a ${errors['max'].max}`;
    return '';
  }

  protected submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    // getRawValue incluye la película aunque esté deshabilitada
    const { asientosDisponibles, ...value } = this.form.getRawValue();
    const seats = Math.trunc(Number(asientosDisponibles));
    this.saved.emit({
      ...value,
      peliculaId: Number(value.peliculaId),
      precio: Number(value.precio),
      // Sin cambios no se envía: con entradas vendidas, la API no deja cambiar la cantidad
      ...(seats !== this.showtime()?.asientosDisponibles && { asientosDisponibles: seats })
    });
  }
}
