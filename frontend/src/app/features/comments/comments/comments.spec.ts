import { HttpTestingController } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { appTestingModule } from '../../../../testing/test-providers';
import { Comments } from './comments';

describe('Comments', () => {
  let component: Comments;
  let fixture: ComponentFixture<Comments>;

  beforeEach(async () => {
    await TestBed.configureTestingModule(appTestingModule).compileComponents();

    fixture = TestBed.createComponent(Comments);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('movieId', 7);
    fixture.autoDetectChanges();

    TestBed.inject(HttpTestingController)
      .expectOne((req) => req.url.endsWith('/comments/movie/7/with-reactions'))
      .flush({
        data: {
          comentarios: [
            {
              id: 1,
              titulo: '',
              contenido: 'Buena',
              usuarioNombre: 'Ana',
              fechaCreacion: '2026-01-01T10:00:00Z',
              fechaActualizacion: '2026-01-02T10:00:00Z'
            }
          ],
          estadisticas: {
            totalComentarios: 1,
            puntuacionPromedio: 4,
            distribucionPuntuaciones: { estrellas5: 0, estrellas4: 1, estrellas3: 0, estrellas2: 0, estrellas1: 0 }
          }
        }
      });
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('pinta cinco estrellas en el promedio, sin repetirlas', () => {
    expect(fixture.nativeElement.querySelectorAll('.estrellas .fa-star').length).toBe(5);
    expect(fixture.nativeElement.querySelectorAll('.estrellas .fa-star.on').length).toBe(4);
  });

  it('marca las reseñas editadas sin espacio antes de la coma', () => {
    expect(fixture.nativeElement.querySelector('.comentario header small').textContent).toMatch(/\S, editado$/);
  });
});
