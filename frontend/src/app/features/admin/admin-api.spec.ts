import { TestBed } from '@angular/core/testing';
import { HttpTestingController } from '@angular/common/http/testing';

import { appTestingModule } from '../../../testing/test-providers';
import { AdminApi } from './admin-api';

describe('AdminApi', () => {
  let service: AdminApi;

  beforeEach(() => {
    TestBed.configureTestingModule(appTestingModule);
    service = TestBed.inject(AdminApi);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('avisa del error si la API falla, en lugar de inventar estadísticas', () => {
    const recibido = vi.fn();
    let estado: number | undefined;
    service.getStats().subscribe({ next: recibido, error: (e) => (estado = e.status) });

    TestBed.inject(HttpTestingController)
      .expectOne((r) => r.url.endsWith('/admin/stats'))
      .flush(null, { status: 500, statusText: 'Error' });

    expect(recibido).not.toHaveBeenCalled();
    expect(estado).toBe(500);
  });

  it('reutiliza las cifras del bar hasta que se invalidan', () => {
    const http = TestBed.inject(HttpTestingController);
    service.getBarStats().subscribe();
    http.expectOne((r) => r.url.endsWith('/admin/bar-stats')).flush({ data: {} });

    service.getBarStats().subscribe();
    http.expectNone((r) => r.url.endsWith('/admin/bar-stats'));

    service.invalidateCache();
    service.getBarStats().subscribe();
    http.expectOne((r) => r.url.endsWith('/admin/bar-stats'));
  });
});
