import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';

import { Billing, DOCUMENT_LABELS, DocumentType } from '../account-api';

export const billingForm = () =>
  new FormGroup({
    documentoTipo: new FormControl<DocumentType>('cedula', { nonNullable: true }),
    documento: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    nombre: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.minLength(2)] }),
    direccion: new FormControl('', { nonNullable: true })
  });

export type BillingForm = ReturnType<typeof billingForm>;

export const billingOf = (form: BillingForm): Billing => {
  const { documentoTipo, documento, nombre, direccion } = form.getRawValue();
  return {
    documentoTipo,
    documento: documento.trim(),
    nombre: nombre.trim(),
    direccion: direccion.trim() || null
  };
};

/** Los campos de una factura, en el perfil y al pagar */
@Component({
  selector: 'app-billing-fields',
  template: `
    <div class="campos" [formGroup]="form()">
      <div>
        <label class="form-label" for="factura-tipo">Documento</label>
        <select class="form-select" id="factura-tipo" formControlName="documentoTipo">
          @for (type of types; track type) {
            <option [value]="type">{{ labels[type] }}</option>
          }
        </select>
      </div>
      <div>
        <label class="form-label" for="factura-numero">Número</label>
        <input class="form-control" id="factura-numero" formControlName="documento" maxlength="20" autocomplete="off" />
      </div>
      <div class="ancho">
        <label class="form-label" for="factura-nombre">Nombre o razón social</label>
        <input class="form-control" id="factura-nombre" formControlName="nombre" maxlength="200" />
      </div>
      <div class="ancho">
        <label class="form-label" for="factura-direccion">Dirección <small>(opcional)</small></label>
        <input class="form-control" id="factura-direccion" formControlName="direccion" maxlength="255" />
      </div>
    </div>
  `,
  styles: `
    .campos {
      display: grid;
      grid-template-columns: minmax(0, 1fr) minmax(0, 2fr);
      gap: var(--s-3);
      margin-bottom: var(--s-3);
    }
    .ancho {
      grid-column: 1 / -1;
    }
    small {
      color: var(--niebla);
    }
    @media (max-width: 480px) {
      .campos {
        grid-template-columns: minmax(0, 1fr);
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule]
})
export class BillingFields {
  readonly form = input.required<FormGroup>();
  protected readonly types: DocumentType[] = ['cedula', 'ruc', 'pasaporte'];
  protected readonly labels = DOCUMENT_LABELS;
}
