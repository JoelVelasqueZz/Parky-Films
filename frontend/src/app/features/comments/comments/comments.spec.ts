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
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('pinta cinco estrellas en el promedio, sin repetirlas', () => {
    component.estadisticas = {
      total_comentarios: 1,
      puntuacion_promedio: 4,
      distribucion_puntuaciones: {
        '5_estrellas': 0,
        '4_estrellas': 1,
        '3_estrellas': 0,
        '2_estrellas': 0,
        '1_estrella': 0
      }
    } as any;
    fixture.detectChanges();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelectorAll('.estrellas .fa-star').length).toBe(5);
  });

  it('marca las reseñas editadas sin espacio antes de la coma', () => {
    component.comentarios = [
      {
        id: 1,
        titulo: '',
        contenido: 'Buena',
        usuario_nombre: 'Ana',
        fecha_creacion: '2026-01-01T10:00:00Z',
        fecha_actualizacion: '2026-01-02T10:00:00Z'
      }
    ] as any;
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.comentario header small').textContent).toMatch(/\S, editado$/);
  });
});
