import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpTestingController } from '@angular/common/http/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';

import { environment } from '../../../../environments/environment';
import { appTestingModule } from '../../../../testing/test-providers';
import { today } from '../../../shared/dates';
import { BarOrder } from '../bar-order-api';
import { Pickup } from './pickup';

describe('Pickup', () => {
  const url = `${environment.apiUrl}/bar-orders`;
  let fixture: ComponentFixture<Pickup>;
  let http: HttpTestingController;
  const element = () => fixture.nativeElement as HTMLElement;
  const text = () => element().textContent!.replace(/\s+/g, ' ');
  const order: BarOrder = { ordenId: '12345678-aaaa', estado: 'pagado', dia: today(), productos: '1 × Canguil' };

  const open = async (query: Record<string, string>) => {
    TestBed.configureTestingModule({
      ...appTestingModule,
      providers: [
        ...appTestingModule.providers!,
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap(query) } } }
      ]
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(Pickup);
    await fixture.whenStable();
  };

  const answer = async (orders: BarOrder[]) => {
    http.expectOne(`${url}/mine`).flush({ data: orders });
    await fixture.whenStable();
  };

  it('al llegar desde el QR de la pantalla pide la preparación', async () => {
    await open({ codigo: 'ABC234' });
    const request = http.expectOne(`${url}/request`);
    expect(request.request.body).toEqual({ codigo: 'ABC234' });
    await answer([order]);
    request.flush({ data: {} });
    await answer([{ ...order, estado: 'preparando' }]);
    expect(text()).toContain('Preparando');
    expect(element().querySelector('#screen-code')).toBeNull();
  });

  it('sin código no pide nada solo, y muestra por qué no se pudo', async () => {
    await open({});
    await answer([order]);
    http.expectNone(`${url}/request`);
    expect(text()).toContain('no se devuelve el dinero');

    const input = element().querySelector<HTMLInputElement>('#screen-code')!;
    input.value = 'viejo1';
    input.dispatchEvent(new Event('input'));
    element().querySelector('form')!.dispatchEvent(new Event('submit'));
    http
      .expectOne(`${url}/request`)
      .flush({ code: 'QR_EXPIRED', error: 'Ese código ya cambió' }, { status: 400, statusText: 'Bad Request' });
    await fixture.whenStable();
    expect(text()).toContain('Ese código ya cambió');
  });
});
