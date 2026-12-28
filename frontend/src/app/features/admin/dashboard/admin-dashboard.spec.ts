import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpTestingController } from '@angular/common/http/testing';

import { appTestingModule } from '../../../../testing/test-providers';
import { environment } from '../../../../environments/environment';
import { AdminDashboard } from './admin-dashboard';

const API = environment.apiUrl;

describe('AdminDashboard', () => {
  let fixture: ComponentFixture<AdminDashboard>;
  let server: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule(appTestingModule).compileComponents();

    server = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(AdminDashboard);
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(fixture.componentInstance).toBeTruthy();
  });

  it('muestra el monto de la actividad sin espacio antes de la coma', () => {
    server.expectOne(`${API}/admin/bar-stats`).flush({
      data: {
        totalProductos: 1,
        productosPopularesBar: [],
        ventasRecientesBar: [{ cliente: 'Ana', cantidad: 2, producto: 'Canguil', fecha: '2026-01-01', total: 12 }]
      }
    });
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.actividad small').textContent).toMatch(/\S, \$12\.00$/);
  });

  it('avisa si fallan los datos del bar, sin repetir la petición', () => {
    server.expectOne(`${API}/admin/bar-stats`).flush(null, { status: 500, statusText: 'Error' });
    fixture.detectChanges();
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('No se pudieron cargar los datos del bar.');
    server.expectNone(`${API}/admin/bar-stats`);
  });
});
