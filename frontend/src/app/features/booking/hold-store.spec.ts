import { HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, RouterStateSnapshot } from '@angular/router';

import { USER, holdData } from '../../../testing/purchase';
import { appTestingModule } from '../../../testing/test-providers';
import { Confirmer } from '../../shared/confirm/confirmer';
import { HoldStore, leavePurchase } from './hold-store';

describe('HoldStore', () => {
  let holds: HoldStore;
  let http: HttpTestingController;

  const open = (hold: ReturnType<typeof holdData> | null) => {
    holds = TestBed.inject(HoldStore);
    http = TestBed.inject(HttpTestingController);
    TestBed.tick();
    http.expectOne((req) => req.url.endsWith('/holds/current')).flush({ data: hold });
  };
  const leaveTo = (url: string) =>
    TestBed.runInInjectionContext(() =>
      leavePurchase(null, {} as ActivatedRouteSnapshot, {} as RouterStateSnapshot, { url } as RouterStateSnapshot)
    );

  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.setItem('auth_token', 'x.y.z');
    localStorage.setItem('current_user', JSON.stringify(USER));
    localStorage.setItem('is_authenticated', 'true');
    TestBed.configureTestingModule(appTestingModule);
  });
  afterEach(() => {
    vi.useRealTimers();
    localStorage.clear();
  });

  it('recupera al entrar la reserva que quedó y cuenta el tiempo', () => {
    open(holdData(600));
    expect(holds.timeLeft()).toBe('10:00');

    vi.advanceTimersByTime(65_000);
    expect(holds.timeLeft()).toBe('8:55');
  });

  it('cuenta con la hora del servidor aunque el reloj del equipo esté mal', () => {
    const server = Date.now() + 3 * 3600_000;
    open(
      holdData(0, {
        horaServidor: new Date(server).toISOString(),
        vence: new Date(server + 120_000).toISOString()
      })
    );
    expect(holds.timeLeft()).toBe('2:00');
  });

  it('al vencer se queda sin asientos', () => {
    open(holdData(30));
    vi.advanceTimersByTime(31_000);
    expect(holds.hold()).toBeNull();
  });

  it('no vence en pantalla mientras se está cobrando', () => {
    open(holdData(30));
    holds.paying.set(true);
    vi.advanceTimersByTime(60_000);
    expect(holds.hold()).not.toBeNull();
  });

  it('deja pasar entre las páginas de la compra sin preguntar', () => {
    open(holdData());
    expect(leaveTo('/bar/3')).toBe(true);
    expect(leaveTo('/checkout')).toBe(true);
    expect(TestBed.inject(Confirmer).question()).toBeNull();
  });

  it('al salir de la compra pregunta: si se queda, conserva los asientos', async () => {
    open(holdData());
    const leaving = leaveTo('/movies');
    expect(TestBed.inject(Confirmer).question()?.lines[0]).toContain('C4, C5');

    TestBed.inject(Confirmer).answer(false);
    expect(await leaving).toBe(false);
    expect(holds.hold()).not.toBeNull();
    http.expectNone((req) => req.method === 'DELETE');
  });

  it('al salir de la compra y aceptar, suelta los asientos en el servidor', async () => {
    open(holdData());
    const leaving = leaveTo('/movies');
    TestBed.inject(Confirmer).answer(true);
    await Promise.resolve();

    http.expectOne((req) => req.method === 'DELETE' && req.url.endsWith('/holds/reserva-1')).flush(null);
    expect(await leaving).toBe(true);
    expect(holds.hold()).toBeNull();
  });
});
