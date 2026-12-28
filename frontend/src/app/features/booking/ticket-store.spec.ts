import { HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { Navbar } from '../../core/layout/navbar/navbar';
import { dayOf } from '../../shared/dates';
import { USER } from '../../../testing/purchase';
import { appTestingModule } from '../../../testing/test-providers';
import { MyTickets } from './my-tickets/my-tickets';
import { TicketStore, UpcomingTicket, shortDay } from './ticket-store';

const inDays = (days: number) => {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return dayOf(date);
};

const ticket = (changes: Partial<UpcomingTicket> = {}): UpcomingTicket => ({
  ordenId: 'orden-1',
  codigoEntrada: 'ABCDEFGH23',
  codigoQr: 'data:image/png;base64,AAAA',
  peliculaTitulo: 'Akira',
  fecha: inDays(1),
  hora: '14:50',
  sala: 'Sala 4',
  asientos: ['E5', 'E6'],
  segundosParaEmpezar: 2 * 86400 + 14 * 3600 + 45 * 60,
  ...changes
});

describe('Próximas entradas', () => {
  let http: HttpTestingController;

  beforeEach(async () => {
    localStorage.clear();
    localStorage.setItem('auth_token', 'x.y.z');
    localStorage.setItem('current_user', JSON.stringify(USER));
    localStorage.setItem('is_authenticated', 'true');
    await TestBed.configureTestingModule(appTestingModule).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => localStorage.clear());

  const open = async (component: typeof Navbar | typeof MyTickets, tickets: UpcomingTicket[]) => {
    const fixture = TestBed.createComponent(component as typeof Navbar);
    TestBed.tick();
    http.expectOne((req) => req.url.endsWith('/orders/tickets')).flush({ data: tickets });
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  };

  it('la barra muestra el boleto de la función más cercana y lleva a «Tus entradas»', async () => {
    const page = await open(Navbar, [ticket(), ticket({ ordenId: 'orden-2', hora: '20:00' })]);
    const link = page.querySelector<HTMLAnchorElement>('a.pase')!;
    expect(link.textContent).toContain('Mañana');
    expect(link.textContent).toContain('14:50');
    expect(link.getAttribute('href')).toBe('/tickets');
  });

  it('sin entradas no hay boleto en la barra y la página invita a la cartelera', async () => {
    expect((await open(Navbar, [])).querySelector('a.pase')).toBeNull();
    const page = TestBed.createComponent(MyTickets);
    await page.whenStable();
    expect(page.nativeElement.textContent).toContain('No tienes entradas próximas');
  });

  it('«Tus entradas» muestra QR, código, asientos y cuánto falta', async () => {
    const page = await open(MyTickets, [ticket()]);
    expect(page.querySelector('img')!.src).toContain('data:image/png');
    for (const text of ['Akira', 'ABCDEFGH23', 'E5', 'E6', 'Sala 4', 'Comienza en 2 d 14 h 45 min']) {
      expect(page.textContent).toContain(text);
    }
  });

  it('la cuenta sale del reloj del servidor y avisa cuando ya empezó', () => {
    const store = TestBed.inject(TicketStore);
    store.load().subscribe();
    http.match((req) => req.url.endsWith('/orders/tickets')).forEach((req) => req.flush({ data: [ticket()] }));
    expect(store.countdown(ticket({ segundosParaEmpezar: 3600 }))).toBe('Comienza en 1 h');
    expect(store.countdown(ticket({ segundosParaEmpezar: -60 }))).toBe('La función ya empezó');
  });

  it('nombra el día como hoy, mañana o por su nombre corto', () => {
    expect([shortDay(inDays(0)), shortDay(inDays(1)), shortDay('2030-05-01')]).toEqual(['Hoy', 'Mañana', 'Mié.']);
  });
});
