import { ComponentFixture, TestBed } from '@angular/core/testing';

import { appTestingModule } from '../../../../testing/test-providers';
import { AdminMoviesComponent } from './admin-movies.component';

describe('AdminMoviesComponent', () => {
  let component: AdminMoviesComponent;
  let fixture: ComponentFixture<AdminMoviesComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule(appTestingModule)
    .compileComponents();

    fixture = TestBed.createComponent(AdminMoviesComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('no repite las tarjetas de resumen al volver a comprobar la pantalla', () => {
    component.vistaActual = 'lista';
    component.cargando = false;
    fixture.detectChanges();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelectorAll('.stat-card').length).toBe(4);
  });
});
