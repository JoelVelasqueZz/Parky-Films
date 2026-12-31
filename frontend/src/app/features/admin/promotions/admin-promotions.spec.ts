import { HttpTestingController } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { appTestingModule } from '../../../../testing/test-providers';
import { AdminPromotion } from '../../promotions/promotion-api';
import { AdminPromotions } from './admin-promotions';

const matinee: AdminPromotion = {
  clave: 'matine',
  tipo: 'entradas',
  nombre: 'Matiné',
  resumen: '20 % menos',
  descripcion: 'De lunes a viernes.',
  dias: [1, 2, 3, 4, 5],
  hoy: true,
  productoId: null,
  imagen: null,
  activa: true,
  vigente: true,
  pideProducto: false
};

describe('AdminPromotions', () => {
  let fixture: ComponentFixture<AdminPromotions>;
  let http: HttpTestingController;
  const control = () => fixture.nativeElement.querySelector('input[role=switch]') as HTMLInputElement;

  beforeEach(async () => {
    await TestBed.configureTestingModule(appTestingModule).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(AdminPromotions);
    fixture.autoDetectChanges();
    http.expectOne((req) => req.url.endsWith('/promotions/admin')).flush({ data: [matinee] });
    await fixture.whenStable();
  });

  it('apaga una promoción', async () => {
    control().click();
    const request = http.expectOne((req) => req.method === 'PUT' && req.url.endsWith('/promotions/matine'));
    expect(request.request.body).toEqual({ activa: false });
    request.flush({ data: { ...matinee, activa: false, vigente: false } });
    await fixture.whenStable();
    expect(control().checked).toBe(false);
    expect(fixture.nativeElement.textContent).toContain('Apagada');
  });

  it('si no se guarda, el control vuelve a su sitio', async () => {
    control().click();
    http.expectOne((req) => req.method === 'PUT').flush({ error: 'No' }, { status: 500, statusText: 'No' });
    await fixture.whenStable();
    http.expectOne((req) => req.url.endsWith('/promotions/admin')).flush({ data: [matinee] });
    await fixture.whenStable();
    expect(control().checked).toBe(true);
  });
});
