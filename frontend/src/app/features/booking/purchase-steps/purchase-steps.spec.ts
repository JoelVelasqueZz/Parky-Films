import { TestBed } from '@angular/core/testing';

import { holdData } from '../../../../testing/purchase';
import { appTestingModule } from '../../../../testing/test-providers';
import { HoldStore } from '../hold-store';
import { PurchaseStep, PurchaseSteps } from './purchase-steps';

describe('Pasos de la compra', () => {
  const show = async (current: PurchaseStep, withSeats: boolean) => {
    await TestBed.configureTestingModule(appTestingModule).compileComponents();
    const holds = TestBed.inject(HoldStore);
    TestBed.tick(); // Sin sesión, al arrancar olvida la reserva
    if (withSeats) holds['set'](holdData());
    const fixture = TestBed.createComponent(PurchaseSteps);
    fixture.componentRef.setInput('current', current);
    fixture.detectChanges();
    const page = fixture.nativeElement as HTMLElement;
    return {
      labels: [...page.querySelectorAll('li')].map((step) => step.textContent!.trim()),
      links: [...page.querySelectorAll('a')].map((link) => link.getAttribute('href')),
      current: page.querySelector('[aria-current=step]')?.textContent
    };
  };

  it('con asientos, deja volver al mapa y al carrito desde el pago', async () => {
    expect(await show('pago', true)).toEqual({
      labels: ['Asientos', 'Carrito', 'Pago'],
      links: ['/seat-selection/5/funcion-1', '/cart'],
      current: 'Pago'
    });
  });

  it('si solo se compra del bar, el primer paso es el bar', async () => {
    expect(await show('carrito', false)).toEqual({
      labels: ['Bar', 'Carrito', 'Pago'],
      links: ['/bar'],
      current: 'Carrito'
    });
  });
});
