import { HttpTestingController } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { appTestingModule } from '../../../../testing/test-providers';
import { AdminReviews } from './admin-reviews';

const REVIEW = {
  id: 9,
  titulo: 'Muy larga',
  contenido: 'No me gustó',
  puntuacion: 2,
  usuarioNombre: 'Ana',
  peliculaTitulo: 'Una película',
  fechaCreacion: '2026-01-01T10:00:00Z'
};

describe('AdminReviews', () => {
  let fixture: ComponentFixture<AdminReviews>;
  let http: HttpTestingController;
  const page = () => fixture.nativeElement as HTMLElement;
  const answer = async (estado: string, data: unknown[]) => {
    http
      .expectOne((req) => req.url.endsWith('/comments/admin') && req.params.get('estado') === estado)
      .flush({ data, pagination: { totalPages: 1 } });
    await fixture.whenStable();
  };

  beforeEach(async () => {
    TestBed.configureTestingModule(appTestingModule);
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(AdminReviews);
    await answer('activo', [REVIEW]);
  });

  it('dice de quién es, sobre qué película y con qué nota', () => {
    const text = page().querySelector('li')!.textContent!;
    for (const part of ['Ana', 'sobre Una película', '2 de 5', 'No me gustó']) expect(text).toContain(part);
  });

  it('oculta una reseña y desde «Ocultas» la vuelve a mostrar', async () => {
    page().querySelector<HTMLButtonElement>('li button')!.click();
    const hide = http.expectOne((req) => req.method === 'PATCH' && req.url.endsWith('/comments/9/status'));
    expect(hide.request.body).toEqual({ estado: 'oculto' });
    hide.flush({ data: {} });
    await answer('activo', []);

    page().querySelectorAll<HTMLButtonElement>('.btn-group button')[1].click();
    await answer('oculto', [REVIEW]);
    page().querySelector<HTMLButtonElement>('li button')!.click();
    const show = http.expectOne((req) => req.method === 'PATCH' && req.url.endsWith('/comments/9/status'));
    expect(show.request.body).toEqual({ estado: 'activo' });
  });
});
