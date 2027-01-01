import { HttpTestingController } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { environment } from '../../../../environments/environment';
import { appTestingModule } from '../../../../testing/test-providers';
import { BarOrder, PurchaseScan } from '../../bar/bar-order-api';
import { BarQueue } from './bar-queue';

const URL = `${environment.apiUrl}/bar-orders`;
const ORDER: BarOrder = {
  ordenId: 'abcdef12-0000-4000-8000-000000000000',
  estado: 'preparando',
  dia: '2030-01-01',
  productos: '2 × Canguil'
};

describe('BarQueue', () => {
  let fixture: ComponentFixture<BarQueue>;
  let http: HttpTestingController;
  const page = () => fixture.nativeElement as HTMLElement;
  const text = () => page().querySelector('.leer')!.textContent!.replace(/\s+/g, ' ');

  const read = async (answer: PurchaseScan, queue: BarOrder[] = []) => {
    const input = page().querySelector<HTMLInputElement>('#purchase-code')!;
    input.value = 'PF-S1:ABC';
    input.dispatchEvent(new Event('input'));
    page().querySelector('form')!.dispatchEvent(new Event('submit'));
    const request = http.expectOne(`${URL}/scan`);
    expect(request.request.body).toEqual({ codigo: 'PF-S1:ABC' });
    request.flush({ data: answer });
    http.expectOne(URL).flush({ data: queue });
    await fixture.whenStable();
  };

  beforeEach(async () => {
    TestBed.configureTestingModule(appTestingModule);
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(BarQueue);
    http.expectOne(URL).flush({ data: [] });
    await fixture.whenStable();
  });
  afterEach(() => fixture.destroy());

  it('leer una compra la pone a preparar y ofrece el paso siguiente', async () => {
    await read({ resultado: 'iniciado', pedido: ORDER }, [ORDER]);
    expect(text()).toContain('A preparar');
    expect(text()).toContain('2 × Canguil');

    page().querySelector<HTMLButtonElement>('.leido button')!.click();
    const request = http.expectOne(`${URL}/${ORDER.ordenId}`);
    expect(request.request.body).toEqual({ estado: 'listo' });
    request.flush({ data: {} });
    http.expectOne(URL).flush({ data: [{ ...ORDER, estado: 'listo' }] });
    await fixture.whenStable();
    expect(page().querySelector('.leido')).toBeNull();
  });

  it('lo que es para otro día no se puede empezar', async () => {
    await read({ resultado: 'otro_dia', pedido: { ...ORDER, estado: 'pagado' } });
    expect(text()).toContain('No es para hoy');
    expect(text()).toContain('Es para el 2030-01-01');
    expect(page().querySelector('.leido button')).toBeNull();
  });

  it('un código que no es de aquí se dice con palabras', async () => {
    await read({ resultado: 'falsa' });
    expect(text()).toContain('Código falso');
    expect(text()).toContain('No es una compra de Parky Films');
  });
});
