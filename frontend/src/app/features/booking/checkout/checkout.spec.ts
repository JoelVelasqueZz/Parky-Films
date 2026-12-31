import { HttpTestingController } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';

import { USER, canguil, holdData, quoteData } from '../../../../testing/purchase';
import { appTestingModule } from '../../../../testing/test-providers';
import { Toaster } from '../../../shared/toast/toaster';
import { CartStore } from '../cart-store';
import { Quote } from '../checkout-api';
import { Checkout } from './checkout';

const OPTIONS = {
  modoDemo: true,
  tarjetas: [
    { id: 'aprobada', nombre: 'Tarjeta aprobada', descripcion: 'El pago se completa' },
    { id: 'rechazada', nombre: 'Tarjeta rechazada', descripcion: 'El banco la rechaza' }
  ],
  paypal: { clientId: null },
  comprobantePorCorreo: false
};

describe('Checkout', () => {
  let fixture: ComponentFixture<Checkout>;
  let http: HttpTestingController;
  let page: HTMLElement;

  const expectUrl = (path: string) => http.expectOne((req) => req.url.endsWith(path));
  const payButton = () => page.querySelector<HTMLButtonElement>('button[type="submit"]')!;

  const open = async (quote: Quote, hold: ReturnType<typeof holdData> | null = null, options: object = OPTIONS) => {
    await TestBed.configureTestingModule(appTestingModule).compileComponents();
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(CartStore).add(canguil(), { cantidad: 1 });
    vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    fixture = TestBed.createComponent(Checkout);
    page = fixture.nativeElement;
    fixture.autoDetectChanges();
    expectUrl('/holds/current').flush({ data: hold });
    expectUrl('/checkout/options').flush({ data: options });
    await fixture.whenStable();
    http.match((req) => req.url.endsWith('/quote')).forEach((req) => !req.cancelled && req.flush({ data: quote }));
    await fixture.whenStable();
  };
  const accept = async () => {
    page.querySelector<HTMLInputElement>('input[name="aceptaTerminos"]')!.click();
    await fixture.whenStable();
  };

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    localStorage.setItem('auth_token', 'x.y.z');
    localStorage.setItem('current_user', JSON.stringify(USER));
    localStorage.setItem('is_authenticated', 'true');
  });
  afterEach(() => localStorage.clear());

  it('muestra el pedido con el total del servidor y no deja pagar con el formulario incompleto', async () => {
    await open(quoteData({ total: 4.54 }));

    expect(page.textContent).toContain('Canguil');
    expect(page.textContent).toContain('Modo demo');
    expect(payButton().textContent).toContain('$4.54');
    expect(payButton().disabled).toBe(true);
  });

  it('no hay dónde escribir una tarjeta: se elige una de prueba y viaja su nombre, sin precios de cada línea', async () => {
    await open(quoteData());
    expect(page.querySelector('[autocomplete^="cc-"], #numeroTarjeta, #cvv')).toBeNull();

    page.querySelector<HTMLInputElement>('input[name="tarjeta"][value="rechazada"]')?.click();
    await accept();
    payButton().click();

    const { body } = expectUrl('/checkout/payments').request;
    expect(body).toMatchObject({ metodo: 'tarjeta', totalEsperado: 4.54, cliente: { email: 'ana@cine.test' } });
    expect(body.productos).toEqual([{ productoId: 3, cantidad: 1, tamanoId: null, extrasIds: [], notas: '' }]);
  });

  it('una tarjeta rechazada deja la compra lista para intentar otra vez', async () => {
    await open(quoteData());
    await accept();
    payButton().click();
    expectUrl('/checkout/payments').flush(
      { code: 'PAYMENT_REJECTED', error: 'El banco rechazó la tarjeta' },
      { status: 402, statusText: 'No' }
    );
    await vi.waitFor(() => expectUrl('/holds/current').flush({ data: null }));
    await fixture.whenStable();

    expect(page.textContent).toContain('El banco rechazó la tarjeta');
    expect(TestBed.inject(CartStore).count()).toBe(1);
  });

  it('si la reserva venció al pagar, el motivo se ve también al volver al carrito', async () => {
    await open(quoteData(), holdData());
    const warning = vi.spyOn(TestBed.inject(Toaster), 'showWarning');
    await accept();
    payButton().click();
    expectUrl('/checkout/payments').flush(
      { code: 'HOLD_EXPIRED', error: 'El tiempo para pagar terminó' },
      { status: 409, statusText: 'No' }
    );
    await vi.waitFor(() => expectUrl('/holds/current').flush({ data: null }));
    await fixture.whenStable();

    expect(warning).toHaveBeenCalledWith('El tiempo para pagar terminó', 8000);
    expect(TestBed.inject(Router).navigate).toHaveBeenCalledWith(['/cart']);
  });

  it('al aprobarse vacía el carrito y lleva a la compra', async () => {
    await open(quoteData());
    await accept();
    payButton().click();
    expectUrl('/checkout/payments').flush({ data: { estado: 'aprobado', ordenId: 'orden-1', puntosGanados: 4 } });

    await vi.waitFor(() => expect(TestBed.inject(CartStore).count()).toBe(0));
    expect(TestBed.inject(Router).navigate).toHaveBeenCalledWith(['/order', 'orden-1'], expect.anything());
  });

  it('el PayPal simulado cobra al confirmar en su ventana, sin pedir cuenta, y el oficial solo sale si está activado', async () => {
    await open(quoteData());
    expect(page.querySelector('input[name="metodoPago"][value="paypal"]')).toBeNull();

    page.querySelector<HTMLInputElement>('input[name="metodoPago"][value="paypal_demo"]')!.click();
    await accept();
    expect(page.querySelector('input[type="password"], app-paypal-button')).toBeNull();
    expect(payButton().textContent).toContain('Pagar con PayPal simulado $4.54');
    payButton().click();
    await fixture.whenStable();

    const demo = page.querySelector<HTMLDialogElement>('app-paypal-demo dialog')!;
    expect(demo.open).toBe(true);
    expect(demo.textContent).toContain('esto no es PayPal');
    await vi.waitFor(() => expect(demo.textContent).toContain('Aprobar pago de prueba'), 4000);
    expect(demo.textContent).toContain('$4.54');
    expect(demo.textContent).toContain('No se cobra dinero real');
    expect(demo.querySelector('input')).toBeNull();
    http.expectNone((req) => req.url.endsWith('/checkout/payments')); // abrirla no cobra

    demo.querySelector<HTMLButtonElement>('.pagar')!.click();
    await fixture.whenStable();
    expect(demo.textContent).toContain('Aprobando el pago de prueba');
    const payment = expectUrl('/checkout/payments');
    expect(payment.request.body).toMatchObject({ metodo: 'paypal_demo', totalEsperado: 4.54 });
    expect(payment.request.body.tarjeta).toBeUndefined();
    payment.flush({ data: { estado: 'aprobado', ordenId: 'orden-2', puntosGanados: 4 } });

    await vi.waitFor(() => expect(demo.textContent).toContain('Pago de prueba aprobado'), 4000);
    await vi.waitFor(
      () => expect(TestBed.inject(Router).navigate).toHaveBeenCalledWith(['/order', 'orden-2'], expect.anything()),
      4000
    );
  }, 15000);

  it('cancelar la ventana de PayPal no cobra, y si el cobro falla se cierra y dice por qué', async () => {
    await open(quoteData());
    page.querySelector<HTMLInputElement>('input[name="metodoPago"][value="paypal_demo"]')!.click();
    await accept();
    const start = async () => {
      payButton().click();
      await vi.waitFor(() => expect(page.querySelector('app-paypal-demo .pagar')).not.toBeNull(), 4000);
    };

    await start();
    page.querySelector<HTMLButtonElement>('app-paypal-demo .volver')!.click();
    await fixture.whenStable();
    expect(page.querySelector('app-paypal-demo')).toBeNull();
    http.expectNone((req) => req.url.endsWith('/checkout/payments'));

    await start();
    page.querySelector<HTMLButtonElement>('app-paypal-demo .pagar')!.click();
    await fixture.whenStable();
    expectUrl('/checkout/payments').flush(
      { code: 'PRICE_CHANGED', error: 'El precio cambió' },
      { status: 409, statusText: 'No' }
    );
    await vi.waitFor(() => expectUrl('/holds/current').flush({ data: null }));
    await vi.waitFor(() => expect(page.querySelector('app-paypal-demo')).toBeNull(), 4000);
    expect(page.textContent).toContain('El precio cambió');
  }, 15000);

  it('la opción de PayPal no ocupa window.paypal, el nombre que usa su SDK', async () => {
    await open(quoteData(), null, { ...OPTIONS, paypal: { clientId: 'cliente' } });

    expect(page.querySelector('input[name="metodoPago"][value="paypal"]')).not.toBeNull();
    // Un elemento con id="paypal" crea esa variable global y el botón no carga
    expect(document.getElementById('paypal')).toBeNull();
  });

  const account = (changes: object = {}) => ({
    data: { terminosAceptados: true, tarjetas: [], facturacion: null, telefono: null, ...changes }
  });
  const answerAccount = async (changes: object) => {
    expectUrl('/account').flush(account(changes));
    await fixture.whenStable();
  };
  const fill = async (selector: string, value: string) => {
    const field = page.querySelector<HTMLInputElement>(selector)!;
    field.value = value;
    field.dispatchEvent(new Event('input'));
    await fixture.whenStable();
  };

  it('sobre $50 no vale «Consumidor final» y no deja pagar sin los datos', async () => {
    await open(quoteData({ total: 60, pideFacturacion: true }));
    await answerAccount({});
    await accept();
    expect(payButton().disabled).toBe(true);

    await fill('#factura-numero', '1710034065');
    await fill('#factura-nombre', 'Ana Paz');
    expect(payButton().disabled).toBe(false);
    payButton().click();
    await fixture.whenStable();
    expect(expectUrl('/checkout/payments').request.body.facturacion).toEqual({
      documentoTipo: 'cedula',
      documento: '1710034065',
      nombre: 'Ana Paz',
      direccion: null
    });
  });

  it('con una tarjeta guardada viaja su número de lista, no una tarjeta de prueba', async () => {
    await open(quoteData());
    await answerAccount({ tarjetas: [{ id: 7, marca: 'Visa', ultimos4: '4242', mes: 12, anio: 2099 }] });
    const select = page.querySelector<HTMLSelectElement>('#tarjeta-guardada')!;
    select.selectedIndex = 1;
    select.dispatchEvent(new Event('change'));
    await accept();
    payButton().click();
    await fixture.whenStable();

    const { body } = expectUrl('/checkout/payments').request;
    expect(body.tarjetaId).toBe(7);
    expect(body.tarjeta).toBeUndefined();
  });

  it('a quien no ha aceptado los términos le pide la edad y guarda la aceptación antes de cobrar', async () => {
    await open(quoteData());
    await answerAccount({ terminosAceptados: false });
    await accept();
    expect(payButton().disabled).toBe(true);

    page.querySelector<HTMLInputElement>('input[name="mayorDe15"]')!.click();
    await fixture.whenStable();
    payButton().click();
    expectUrl('/legal').flush({ data: { version: '2026-12-01' } });
    await vi.waitFor(() => {
      const { body } = expectUrl('/account/acceptances').request;
      expect(body).toEqual({ version: '2026-12-01', aceptaTerminos: true, mayorDe15: true });
    });
    http.expectNone((req) => req.url.endsWith('/checkout/payments'));
  });

  it('si los puntos cubren todo, no pide otro método de pago', async () => {
    await open(
      quoteData({ total: 0, puntos: { disponibles: 454, maximo: 454, usados: 454, descuento: 4.54, porGanar: 0 } })
    );
    expect(page.querySelector('input[name="metodoPago"]')).toBeNull();

    await accept();
    payButton().click();
    expect(expectUrl('/checkout/payments').request.body.metodo).toBe('puntos');
  });
});
