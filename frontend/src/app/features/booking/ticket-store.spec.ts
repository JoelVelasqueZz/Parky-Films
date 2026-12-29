import { HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { Navbar } from '../../core/layout/navbar/navbar';
import { dayOf } from '../../shared/dates';
import { USER } from '../../../testing/purchase';
import { appTestingModule } from '../../../testing/test-providers';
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

  const answer = (tickets: UpcomingTicket[]) => {
    TestBed.tick();
    http.expectOne((req) => req.url.endsWith('/orders/tickets')).flush({ data: tickets });
  };
  const navbar = async (tickets: UpcomingTicket[]) => {
    const fixture = TestBed.createComponent(Navbar);
    answer(tickets);
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  };
  const profile = async (url: string, tickets: UpcomingTicket[]) => {
    const harness = await RouterTestingHarness.create(url);
    answer(tickets);
    harness.detectChanges();
    return harness.routeNativeElement!;
  };
  const tabs = (page: HTMLElement) => [...page.querySelectorAll('.nav-tabs a')].map((tab) => tab.textContent!.trim());

  it('la barra muestra el boleto de la función más cercana y lleva a la sección del perfil', async () => {
    const page = await navbar([ticket(), ticket({ ordenId: 'orden-2', hora: '20:00' })]);
    const link = page.querySelector<HTMLAnchorElement>('a.pase')!;
    expect(link.textContent).toContain('Mañana');
    expect(link.textContent).toContain('14:50');
    expect(link.getAttribute('href')).toBe('/profile?seccion=entradas');
  });

  it('sin entradas próximas no hay boleto en la barra ni sección en el perfil', async () => {
    expect((await navbar([])).querySelector('a.pase')).toBeNull();
    const harness = await RouterTestingHarness.create('/profile?seccion=entradas');
    expect(tabs(harness.routeNativeElement!)).not.toContain('Tus entradas');
    expect(harness.routeNativeElement!.textContent).toContain('Datos de la cuenta');
  });

  it('el perfil abre «Tus entradas» con QR, código, asientos y cuánto falta', async () => {
    const page = await profile('/profile?seccion=entradas', [ticket()]);
    expect(page.querySelector<HTMLImageElement>('app-my-tickets img')!.src).toContain('data:image/png');
    for (const text of [
      'Hola, Ana Prueba',
      'Akira',
      'ABCDEFGH23',
      'E5',
      'E6',
      'Sala 4',
      'Comienza en 2 d 14 h 45 min'
    ]) {
      expect(page.textContent).toContain(text);
    }
  });

  it('el perfil ofrece la sección sin abrirla, y cada pestaña muestra lo suyo', async () => {
    const page = await profile('/profile', [ticket()]);
    expect(tabs(page)).toEqual([
      'Tus entradas',
      'Información personal',
      'Tarjetas y facturación',
      'Puntos',
      'Mis comentarios',
      'Estadísticas',
      'Privacidad'
    ]);
    expect(page.textContent).toContain('Datos de la cuenta');
    await TestBed.inject(Router).navigateByUrl('/profile?seccion=puntos');
    await new Promise((resolve) => setTimeout(resolve));
    expect(page.textContent).toContain('Progreso hacia tu próxima recompensa');
    expect(page.textContent).not.toContain('Datos de la cuenta');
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
