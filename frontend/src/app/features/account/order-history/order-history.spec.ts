import { HttpTestingController } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { appTestingModule } from '../../../../testing/test-providers';
import { OrderHistory } from './order-history';

describe('OrderHistory', () => {
  let component: OrderHistory;
  let fixture: ComponentFixture<OrderHistory>;

  beforeEach(async () => {
    await TestBed.configureTestingModule(appTestingModule).compileComponents();

    fixture = TestBed.createComponent(OrderHistory);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('muestra la película comprada y pide solo el tipo elegido', async () => {
    const http = TestBed.inject(HttpTestingController);
    const list = (tipo: string | null) =>
      http.expectOne((req) => req.url.endsWith('/orders') && req.params.get('tipo') === tipo);
    const order = {
      id: '86c24ead-0000',
      total: 9,
      subtotal: 8,
      estado: 'completada',
      metodoPago: 'Tarjeta de prueba',
      fechaCreacion: '2030-04-28T10:00:00Z',
      totalEntradas: 2,
      totalProductosBar: 1,
      peliculaTitulo: 'Akira',
      peliculaPoster: 'parky.svg',
      funcionFecha: '2030-05-01',
      funcionHora: '20:00',
      funcionSala: 'Sala 4',
      productos: '1 × Canguil',
      porAsistir: true,
      cancelable: true
    };
    list(null).flush({ data: [order], pagination: { hasMore: false } });
    await fixture.whenStable();
    const page = fixture.nativeElement as HTMLElement;
    for (const text of ['Akira', 'Por asistir', 'Mié. 1 may · 20:00, Sala 4', '2 entradas', '1 × Canguil']) {
      expect(page.textContent).toContain(text);
    }

    [...page.querySelectorAll<HTMLButtonElement>('.tipos button')].find((b) => b.textContent!.includes('Bar'))!.click();
    list('bar').flush({ data: [], pagination: { hasMore: false } });
    await fixture.whenStable();
    expect(page.textContent).toContain('Aún no has comprado en el bar');
  });

  it('el filtro por estado lo pide al servidor, para que salgan también las que no estaban cargadas', async () => {
    const http = TestBed.inject(HttpTestingController);
    const list = (estado: string | null) =>
      http.expectOne((req) => req.url.endsWith('/orders') && req.params.get('estado') === estado);
    const empty = { data: [], pagination: { hasMore: false } };
    list(null).flush(empty);
    await fixture.whenStable();
    const page = fixture.nativeElement as HTMLElement;

    [...page.querySelectorAll('button')].find((b) => b.textContent!.trim() === 'Filtros')!.click();
    await fixture.whenStable();
    const select = page.querySelector<HTMLSelectElement>('#f-estado')!;
    select.value = 'cancelada';
    select.dispatchEvent(new Event('change'));
    list('cancelada').flush(empty);
    await fixture.whenStable();

    expect(page.textContent).toContain('Ninguna compra coincide con los filtros');
  });
});
