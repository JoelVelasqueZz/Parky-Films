import { HttpTestingController } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { USER, canguil, holdData, quoteData } from '../../../../testing/purchase';
import { appTestingModule } from '../../../../testing/test-providers';
import { CartStore } from '../cart-store';
import { ShoppingCart } from './shopping-cart';

describe('ShoppingCart', () => {
  let fixture: ComponentFixture<ShoppingCart>;
  let http: HttpTestingController;
  let page: HTMLElement;

  const quoteRequest = () => http.match((req) => req.url.endsWith('/quote') && true).filter((req) => !req.cancelled)[0];

  beforeEach(async () => {
    localStorage.clear();
    localStorage.setItem('auth_token', 'x.y.z');
    localStorage.setItem('current_user', JSON.stringify(USER));
    localStorage.setItem('is_authenticated', 'true');
    await TestBed.configureTestingModule(appTestingModule).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => localStorage.clear());

  const open = async (hold: ReturnType<typeof holdData> | null) => {
    fixture = TestBed.createComponent(ShoppingCart);
    page = fixture.nativeElement;
    fixture.autoDetectChanges();
    http.expectOne((req) => req.url.endsWith('/holds/current')).flush({ data: hold });
    await fixture.whenStable();
  };

  it('vacío, invita a la cartelera sin pedir precios', async () => {
    await open(null);
    expect(page.textContent).toContain('Tu carrito está vacío');
    expect(quoteRequest()).toBeUndefined();
  });

  it('muestra los asientos apartados y el total que calcula el servidor', async () => {
    TestBed.inject(CartStore).add(canguil(), { cantidad: 1 });
    await open(holdData());

    const request = quoteRequest();
    expect(request.request.body).toMatchObject({ reservaId: 'reserva-1', productos: [{ productoId: 3, cantidad: 1 }] });
    request.flush({ data: quoteData({ total: 24.4 }) });
    await fixture.whenStable();

    expect(page.textContent).toContain('C4');
    expect(page.textContent).toContain('Niño');
    expect(page.textContent).toContain('La identificación');
    expect(page.querySelector('.total')!.textContent).toContain('$24.40');
  });

  it('con una promoción muestra lo normal, lo que queda y cuánto se ahorra', async () => {
    TestBed.inject(CartStore).add(canguil(), { cantidad: 1 });
    await open(holdData());
    const [adult, child] = holdData().asientos;
    const [product] = quoteData().productos;
    quoteRequest().flush({
      data: quoteData({
        entradas: [
          { ...adult, tipoNombre: 'General', precioNormal: 10, precio: 7 },
          { ...child, tipoNombre: 'Niño', precioNormal: 7.5, precio: 0 }
        ],
        productos: [{ ...product, subtotal: 3 }],
        promociones: [{ clave: 'martes_cine', nombre: 'Martes de cine', ahorro: 3 }]
      })
    });
    await fixture.whenStable();

    expect([...page.querySelectorAll('s')].map((s) => s.textContent)).toEqual(['$10.00', '$7.50', '$4.00']);
    expect(page.textContent).toContain('Gratis');
    const saving = page.querySelector('app-savings')!.textContent;
    expect(saving).toContain('Martes de cine');
    expect(saving).toContain('Ahorras $3.00');
  });

  it('señala el producto que ya no se vende', async () => {
    TestBed.inject(CartStore).add(canguil(), { cantidad: 1 });
    await open(null);
    quoteRequest().flush(
      {
        code: 'PRODUCT_UNAVAILABLE',
        error: 'Hay productos no disponibles',
        fields: [{ field: 'productos[0]', message: 'Canguil no está disponible' }]
      },
      { status: 409, statusText: 'No' }
    );
    await fixture.whenStable();

    expect(page.querySelector('.linea-problema')!.textContent).toContain('Canguil no está disponible');
    expect(page.querySelector('.pagar')).toBeNull();
  });
});
