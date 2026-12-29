import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';

import { rejectionReason } from '../../../../core/http/api-error';
import { Confirmer } from '../../../../shared/confirm/confirmer';
import { Toaster } from '../../../../shared/toast/toaster';
import { AccountApi, CARD_BRANDS, SavedCard } from '../../account-api';
import { BillingFields, billingForm, billingOf } from '../../billing-fields/billing-fields';

/** Tarjetas de prueba guardadas y datos para la factura */
@Component({
  selector: 'app-payment-data',
  templateUrl: './payment-data.html',
  styleUrls: ['../panel.css', './payment-data.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, BillingFields]
})
export class PaymentData {
  private readonly api = inject(AccountApi);
  private readonly toaster = inject(Toaster);
  private readonly confirmer = inject(Confirmer);

  protected readonly brands = CARD_BRANDS;
  protected readonly months = Array.from({ length: 12 }, (_, i) => i + 1);
  protected readonly years = Array.from({ length: 11 }, (_, i) => new Date().getFullYear() + i);

  protected readonly cards = signal<SavedCard[]>([]);
  protected readonly problem = signal('');
  /** Hay datos guardados: sin ellos las facturas van a «Consumidor final» */
  protected readonly billed = signal(false);
  protected readonly billing = billingForm();

  protected readonly card = new FormGroup({
    marca: new FormControl(CARD_BRANDS[0], { nonNullable: true }),
    ultimos4: new FormControl('', { nonNullable: true, validators: [Validators.pattern(/^\d{4}$/)] }),
    mes: new FormControl(12, { nonNullable: true }),
    anio: new FormControl(new Date().getFullYear() + 1, { nonNullable: true })
  });

  constructor() {
    this.load();
  }

  private load(): void {
    this.api.get().subscribe({
      next: ({ tarjetas, facturacion }) => {
        this.cards.set(tarjetas);
        this.billed.set(!!facturacion);
        if (facturacion) this.billing.patchValue({ ...facturacion, direccion: facturacion.direccion ?? '' });
      },
      error: () => this.problem.set('No pudimos cargar tus datos. Vuelve a entrar en la sección.')
    });
  }

  protected addCard(): void {
    if (this.card.invalid || !this.card.controls.ultimos4.value) {
      this.problem.set('Escribe los 4 últimos dígitos de la tarjeta');
      return;
    }
    const { marca, ultimos4, mes, anio } = this.card.getRawValue();
    this.problem.set('');
    this.api.addCard({ marca, ultimos4, mes: Number(mes), anio: Number(anio) }).subscribe({
      next: () => {
        this.card.controls.ultimos4.reset();
        this.toaster.showSuccess('Tarjeta guardada');
        this.load();
      },
      error: (error) => this.problem.set(rejectionReason(error, 'No pudimos guardar la tarjeta'))
    });
  }

  protected async removeCard(card: SavedCard): Promise<void> {
    const accepted = await this.confirmer.ask({
      title: 'Quitar tarjeta',
      lines: [`${card.marca} terminada en ${card.ultimos4}`],
      accept: 'Quitar',
      reject: 'Volver'
    });
    if (!accepted) return;
    this.api.removeCard(card.id).subscribe({
      next: () => this.load(),
      error: (error) => this.toaster.showError(rejectionReason(error, 'No pudimos quitar la tarjeta'))
    });
  }

  protected saveBilling(): void {
    if (this.billing.invalid) {
      this.billing.markAllAsTouched();
      this.problem.set('Completa el número de documento y el nombre de la factura');
      return;
    }
    this.problem.set('');
    this.api.saveBilling(billingOf(this.billing)).subscribe({
      next: () => {
        this.billed.set(true);
        this.toaster.showSuccess('Datos de facturación guardados');
      },
      error: (error) => this.problem.set(rejectionReason(error, 'No pudimos guardar los datos'))
    });
  }

  protected removeBilling(): void {
    this.api.saveBilling(null).subscribe({
      next: () => {
        this.billed.set(false);
        this.billing.reset();
        this.toaster.showSuccess('Tus compras irán a «Consumidor final»');
      },
      error: (error) => this.toaster.showError(rejectionReason(error, 'No pudimos quitar los datos'))
    });
  }
}
