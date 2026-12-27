import { ComponentFixture, TestBed } from '@angular/core/testing';

import { appTestingModule } from '../../../testing/test-providers';
import { CommentsComponent } from './comments.component';

describe('CommentsComponent', () => {
  let component: CommentsComponent;
  let fixture: ComponentFixture<CommentsComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule(appTestingModule)
    .compileComponents();

    fixture = TestBed.createComponent(CommentsComponent);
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
      distribucion_puntuaciones: { '5_estrellas': 0, '4_estrellas': 1, '3_estrellas': 0, '2_estrellas': 0, '1_estrella': 0 }
    } as any;
    fixture.detectChanges();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelectorAll('.estrellas .fa-star').length).toBe(5);
  });
});
