import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpTestingController } from '@angular/common/http/testing';

import { environment } from '../../../../environments/environment';
import { appTestingModule } from '../../../../testing/test-providers';
import { OrderDetails } from '../order-api';
import { ScheduleChange } from './schedule-change';

describe('ScheduleChange', () => {
  let fixture: ComponentFixture<ScheduleChange>;
  let http: HttpTestingController;
  const text = () => (fixture.nativeElement as HTMLElement).textContent!.replace(/\s+/g, ' ');

  beforeEach(async () => {
    TestBed.configureTestingModule(appTestingModule);
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(ScheduleChange);
    fixture.componentRef.setInput('order', {
      id: 'orden-1',
      estado: 'completada',
      cambio: {
        respuesta: null,
        antes: { fecha: '2030-01-07', hora: '17:00', sala: 'Sala 1' },
        despues: { fecha: '2030-01-08', hora: '19:00', sala: 'Sala 4' },
        motivo: 'Mantenimiento'
      }
    } as unknown as OrderDetails);
    await fixture.whenStable();
  });

  it('muestra el horario anterior, el nuevo y el motivo', () => {
    expect(text()).toContain('17:00, Sala 1');
    expect(text()).toContain('19:00, Sala 4');
    expect(text()).toContain('Mantenimiento');
  });

  it('aceptar manda la respuesta y avisa a quien muestra la compra', async () => {
    let answered = false;
    fixture.componentInstance.answered.subscribe(() => (answered = true));
    (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('.btn-primary')!.click();
    const request = http.expectOne(`${environment.apiUrl}/orders/orden-1/change-response`);
    expect(request.request.body).toEqual({ respuesta: 'aceptar' });
    request.flush({ data: {} });
    await fixture.whenStable();
    expect(answered).toBe(true);
  });
});
