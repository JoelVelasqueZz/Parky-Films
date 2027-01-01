import { HttpTestingController } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { canguil } from '../../../../testing/purchase';
import { appTestingModule } from '../../../../testing/test-providers';
import { Promotion } from '../promotion-api';
import { Promotions } from './promotions';

const promotion = (changes: Partial<Promotion>): Promotion => ({
  clave: 'matine',
  tipo: 'entradas',
  nombre: 'Matiné',
  resumen: '20 % menos',
  descripcion: 'De lunes a viernes.',
  dias: [1, 2, 3, 4, 5],
  hoy: true,
  productoId: null,
  imagen: null,
  ...changes
});

describe('Promotions', () => {
  let fixture: ComponentFixture<Promotions>;
  let page: HTMLElement;
  let http: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule(appTestingModule).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(Promotions);
    page = fixture.nativeElement;
    fixture.autoDetectChanges();
  });

  const promotionsRequest = () => http.expectOne((req) => req.url.endsWith('/promotions'));

  it('separa las que valen hoy y enlaza cada una con donde se usa', async () => {
    promotionsRequest().flush({
      data: [
        promotion({}),
        promotion({ clave: 'noche_dos', tipo: 'bar', nombre: 'Noche para dos', dias: null, productoId: 9 }),
        promotion({ clave: 'domingo_familia', nombre: 'Domingo en familia', dias: [7], hoy: false })
      ]
    });
    await fixture.whenStable();

    const names = (selector: string) =>
      [...page.querySelectorAll(`${selector} h3 a`)].map((link) => [
        link.textContent!.trim(),
        link.getAttribute('href')
      ]);
    expect(names('[aria-labelledby=promo-hoy]')).toEqual([
      ['Matiné', '/movies'],
      ['Noche para dos', '/bar/9']
    ]);
    expect(names('[aria-labelledby=promo-semana]')).toEqual([['Domingo en familia', '/movies']]);
    expect(page.textContent).toContain('De lunes a viernes. Vale hoy.');
  });

  it('muestra los combos que se pueden comprar', async () => {
    http
      .expectOne((req) => req.url.endsWith('/bar'))
      .flush({
        data: [
          canguil(),
          canguil({ id: 8, nombre: 'Combo clásico', esCombo: true, precio: 9, descuento: 1 }),
          canguil({ id: 9, nombre: 'Combo agotado', esCombo: true, existencias: 0 })
        ]
      });
    await fixture.whenStable();
    const combos = page.querySelector('.combos')!;
    expect(combos.querySelectorAll('li').length).toBe(1);
    expect(combos.textContent).toContain('$8.00');
  });

  it('si no cargan, deja reintentar', async () => {
    promotionsRequest().flush(null, { status: 500, statusText: 'No' });
    await fixture.whenStable();
    [...page.querySelectorAll('button')].find((button) => button.textContent!.includes('Reintentar'))!.click();
    promotionsRequest().flush({ data: [] });
    await fixture.whenStable();
    expect(page.textContent).toContain('Ahora no hay promociones');
  });
});
