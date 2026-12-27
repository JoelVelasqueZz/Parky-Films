import { ComponentFixture, TestBed } from '@angular/core/testing';

import { appTestingModule } from '../../../../testing/test-providers';
import { AdminDashboardComponent } from './admin-dashboard.component';

describe('AdminDashboardComponent', () => {
  let component: AdminDashboardComponent;
  let fixture: ComponentFixture<AdminDashboardComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule(appTestingModule)
    .compileComponents();

    fixture = TestBed.createComponent(AdminDashboardComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('muestra el monto de la actividad sin espacio antes de la coma', () => {
    vi.spyOn(component, 'getActividadRecienteCombinada').mockReturnValue([
      { tipo: 'nueva_orden', descripcion: 'Nueva orden', fecha: '2026-01-01T10:00:00Z', monto: 12 }
    ]);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.actividad small').textContent).toMatch(/\S, \$12\.00$/);
  });
});
