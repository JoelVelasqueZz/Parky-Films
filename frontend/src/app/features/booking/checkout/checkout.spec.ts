import { HttpTestingController } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { appTestingModule } from '../../../../testing/test-providers';
import { Checkout } from './checkout';

const BAR_ITEM = {
  id: '1',
  tipo: 'bar',
  barProduct: { id: 3, nombre: 'Canguil', categoria: 'canguil', precio: 4, esCombo: false },
  cantidad: 1,
  precio: 4,
  subtotal: 4
};

describe('Checkout', () => {
  let fixture: ComponentFixture<Checkout>;
  let http: HttpTestingController;
  let page: HTMLElement;

  const expectPost = (path: string) => http.expectOne((req) => req.url.endsWith(`/orders/checkout/${path}`));

  const type = (selector: string, value: string, event = 'input') => {
    const field = page.querySelector<HTMLInputElement>(selector)!;
    field.value = value;
    field.dispatchEvent(new Event(event));
  };

  beforeEach(async () => {
    localStorage.setItem('movieCart', JSON.stringify([BAR_ITEM]));
    await TestBed.configureTestingModule(appTestingModule).compileComponents();

    fixture = TestBed.createComponent(Checkout);
    http = TestBed.inject(HttpTestingController);
    page = fixture.nativeElement;
    fixture.autoDetectChanges();
    await fixture.whenStable();

    expectPost('initialize').flush({
      data: {
        totals: { subtotal: 4, serviceFee: 0.2, taxes: 0.34, total: 4.54 },
        points: { available: 0, toEarn: 4 }
      }
    });
    await fixture.whenStable();
  });

  afterEach(() => {
    localStorage.removeItem('movieCart');
    vi.useRealTimers();
  });

  it('muestra el pedido y no deja pagar con el formulario incompleto', () => {
    expect(page.textContent).toContain('Canguil');
    expect(page.querySelector<HTMLButtonElement>('button[type="submit"]')!.disabled).toBe(true);
  });

  it('valida la tarjeta en el navegador y no la envía al servidor', async () => {
    type('#nombre', 'Ana Prueba');
    type('#email', 'ana@cine.test');
    type('#numeroTarjeta', '4111111111111111');
    type('#mes', '12', 'change');
    type('#anio', String(new Date().getFullYear() + 1), 'change');
    type('#cvv', '987');
    page.querySelector<HTMLInputElement>('input[name="aceptaTerminos"]')!.click();
    await fixture.whenStable();

    expect(page.textContent).toContain('Tarjeta Visa válida');

    vi.useFakeTimers();
    page.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    expectPost('validate').flush({ data: { available: true, items: [], errors: [] } });
    vi.advanceTimersByTime(2000);

    const request = expectPost('process');
    expect(request.request.body.metodoPago).toBe('tarjeta');
    expect(request.request.body.tarjeta).toBeUndefined();
    expect(JSON.stringify(request.request.body)).not.toMatch(/4111|987/);
  });
});
