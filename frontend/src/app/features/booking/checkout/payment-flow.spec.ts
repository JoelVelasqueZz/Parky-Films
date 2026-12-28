import { HttpTestingController, TestRequest } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { appTestingModule } from '../../../../testing/test-providers';
import { Payment, PaymentRequest } from '../checkout-api';
import { PaymentFlow } from './payment-flow';

const REQUEST: Omit<PaymentRequest, 'clave'> = {
  reservaId: 'reserva-1',
  productos: [],
  puntos: 0,
  metodo: 'tarjeta',
  tarjeta: 'aprobada',
  totalEsperado: 20,
  cliente: { nombre: 'Ana Prueba', email: 'ana@cine.test' }
};

describe('PaymentFlow', () => {
  let flow: PaymentFlow;
  let http: HttpTestingController;

  const payment = (estado: Payment['estado'], motivo: string | null = null) => ({
    data: { estado, motivo, ordenId: 'orden-1' }
  });
  const sent = (): TestRequest => http.expectOne((req) => req.method === 'POST' && req.url.endsWith('/payments'));
  const asked = (): TestRequest => http.expectOne((req) => req.method === 'GET' && req.url.includes('/payments/'));
  const wait = (ms = 0) => vi.advanceTimersByTimeAsync(ms);

  beforeEach(() => {
    vi.useFakeTimers();
    sessionStorage.clear();
    TestBed.configureTestingModule(appTestingModule);
    flow = TestBed.inject(PaymentFlow);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => vi.useRealTimers());

  it('si la conexión se corta, pregunta qué pasó con la misma clave en vez de cobrar otra vez', async () => {
    const result = flow.pay(REQUEST);
    const request = sent();
    request.error(new ProgressEvent('error'));
    await wait();

    const status = asked();
    expect(status.request.url).toContain(request.request.body.clave);
    status.flush(payment('aprobado'));

    expect((await result).ordenId).toBe('orden-1');
  });

  it('espera mientras el pago sigue en proceso', async () => {
    const result = flow.pay(REQUEST);
    sent().flush(payment('en_proceso'));
    await wait();
    asked().flush(payment('en_proceso'));
    await wait(3000);
    asked().flush(payment('aprobado'));

    expect((await result).estado).toBe('aprobado');
  });

  it('si el servidor no recibió el pago, reintentar la misma compra usa la misma clave', async () => {
    const result = flow.pay(REQUEST).catch((error: Error) => error.message);
    const first = sent();
    first.error(new ProgressEvent('error'));
    await wait();
    asked().flush(null, { status: 404, statusText: 'No' });
    await wait(3000);
    asked().flush(null, { status: 404, statusText: 'No' });

    expect(await result).toContain('no se hizo ningún cobro');
    flow.pay(REQUEST).catch(() => undefined);
    expect(sent().request.body.clave).toBe(first.request.body.clave);
  });

  it('un rechazo llega como error y el siguiente intento usa otra clave', async () => {
    const result = flow.pay(REQUEST).catch((error) => error.error.code);
    const first = sent();
    first.flush({ code: 'PAYMENT_REJECTED', error: 'Rechazada' }, { status: 402, statusText: 'No' });

    expect(await result).toBe('PAYMENT_REJECTED');
    expect(flow.pending).toBe(false);
    flow.pay(REQUEST).catch(() => undefined);
    expect(sent().request.body.clave).not.toBe(first.request.body.clave);
  });

  it('al recargar la página, recupera el pago que quedó a medias', async () => {
    sessionStorage.setItem('parky.pago', 'clave-anterior');
    const result = flow.resume();
    asked().flush(payment('aprobado'));

    expect((await result)?.ordenId).toBe('orden-1');
  });

  it('sin noticias del servidor, conserva la clave para volver a preguntar', async () => {
    sessionStorage.setItem('parky.pago', 'clave-anterior');
    const result = flow.resume();
    for (let i = 0; i < 10; i++) {
      asked().error(new ProgressEvent('error'));
      await wait(3000);
    }

    expect((await result)?.estado).toBe('en_proceso');
    expect(flow.pending).toBe(true);
  });
});
