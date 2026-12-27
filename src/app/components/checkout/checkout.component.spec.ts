import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpTestingController } from '@angular/common/http/testing';

import { appTestingModule } from '../../../testing/test-providers';
import { CheckoutComponent } from './checkout.component';

describe('CheckoutComponent', () => {
  let component: CheckoutComponent;
  let fixture: ComponentFixture<CheckoutComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule(appTestingModule)
    .compileComponents();

    fixture = TestBed.createComponent(CheckoutComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('valida la tarjeta en el navegador y no la envía al servidor', () => {
    Object.assign(component.datosCheckout, {
      nombre: 'Ana Prueba', email: 'ana@cine.test', metodoPago: 'tarjeta',
      numeroTarjeta: '4111 1111 1111 1111', mesExpiracion: '12', anioExpiracion: '2099', cvv: '987'
    });
    component.onNumeroTarjetaChange();
    expect(component.validacionTarjeta.valid).toBeTrue();

    component.finalizarPago();

    const peticion = TestBed.inject(HttpTestingController).expectOne((req) => req.url.endsWith('/orders/checkout/process'));
    expect(peticion.request.body.metodo_pago).toBe('tarjeta');
    expect(peticion.request.body.tarjeta).toBeUndefined();
    expect(JSON.stringify(peticion.request.body)).not.toMatch(/4111|987/);
  });
});
