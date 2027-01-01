import { HttpTestingController } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';

import { environment } from '../../../../environments/environment';
import { appTestingModule } from '../../../../testing/test-providers';
import { SeatSelection } from './seat-selection';

const API = environment.apiUrl;
const showtime = {
  id: 'funcion-1',
  peliculaId: 5,
  fecha: '2999-05-01',
  hora: '20:00',
  sala: 'Sala 1',
  formato: '2D',
  precio: 10,
  pelicula: { titulo: 'Akira', poster: 'poster.jpg' },
  promociones: [{ clave: 'matine', nombre: 'Matiné', resumen: '20 % menos' }]
};
const seat = (id: number, fila: string, numero: number, changes = {}) => ({
  id,
  seatId: fila + numero,
  fila,
  numero,
  precio: 10,
  esVip: false,
  estaOcupado: false,
  estaReservado: false,
  estaDeshabilitado: false,
  ...changes
});

describe('SeatSelection', () => {
  let fixture: ComponentFixture<SeatSelection>;
  let page: HTMLElement;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      ...appTestingModule,
      providers: [
        ...(appTestingModule.providers ?? []),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: convertToParamMap({ movieId: '5', funcionId: 'funcion-1' }) } }
        }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(SeatSelection);
    page = fixture.nativeElement;
    document.body.append(page);
    fixture.detectChanges();
    const server = TestBed.inject(HttpTestingController);
    server.expectOne(`${API}/functions/funcion-1`).flush({ data: showtime });
    await fixture.whenStable();
    server
      .expectOne((request) => request.url.includes('funcion-1') && request.url.includes('seats'))
      .flush({
        data: [
          seat(1, 'A', 1, { estaOcupado: true }),
          seat(2, 'A', 2),
          seat(3, 'A', 3, { estaOcupado: true }),
          seat(4, 'A', 4),
          seat(5, 'B', 1),
          seat(6, 'B', 2, { estaReservado: true }),
          seat(7, 'B', 3)
        ]
      });
    await fixture.whenStable();
    fixture.detectChanges();
  });

  afterEach(() => page.remove());

  const press = (key: string) => {
    document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
    fixture.detectChanges();
    return document.activeElement!.getAttribute('aria-label')!.split(',').slice(0, 2).join('');
  };

  it('avisa de la promoción de la función antes de elegir asientos', () => {
    expect(page.querySelector('.r-promo')!.textContent).toMatch(/Matiné\s+20 % menos/);
  });

  it('el mapa es una sola parada del tabulador y con las flechas se saltan los ocupados', () => {
    const stops = page.querySelectorAll<HTMLElement>('.mapa [tabindex="0"]');
    expect(stops.length).toBe(1);

    stops[0].focus();
    expect(document.activeElement!.getAttribute('aria-label')).toContain('Fila A, asiento 2');
    expect(press('ArrowRight')).toBe('Fila A asiento 4');
    expect(press('ArrowDown')).toBe('Fila B asiento 3');
    expect(press('ArrowLeft')).toBe('Fila B asiento 1');
    expect(press('End')).toBe('Fila B asiento 3');
    expect(press('ArrowUp')).toMatch(/^Fila A asiento [24]$/);
  });

  it('al elegir, el asiento queda marcado y entra en el resumen', () => {
    page.querySelector<HTMLButtonElement>('#asiento-4')!.click();
    fixture.detectChanges();
    expect(page.querySelector('#asiento-4')!.getAttribute('aria-pressed')).toBe('true');
    expect(page.querySelector('.r-lista')!.textContent).toContain('A4');
  });
});
