import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpTestingController } from '@angular/common/http/testing';

import { environment } from '../../../../environments/environment';
import { appTestingModule } from '../../../../testing/test-providers';
import { TicketCheck } from '../staff-api';
import { TicketValidator } from './ticket-validator';

describe('TicketValidator', () => {
  let fixture: ComponentFixture<TicketValidator>;
  let http: HttpTestingController;
  const text = () => (fixture.nativeElement as HTMLElement).textContent!.replace(/\s+/g, ' ');

  const read = async (answer: TicketCheck) => {
    const element = fixture.nativeElement as HTMLElement;
    const input = element.querySelector<HTMLInputElement>('#ticket-code')!;
    input.value = 'ABCDEFGHJK';
    input.dispatchEvent(new Event('input'));
    element.querySelector('form')!.dispatchEvent(new Event('submit'));
    const request = http.expectOne(`${environment.apiUrl}/tickets/validate`);
    expect(request.request.body).toEqual({ codigo: 'ABCDEFGHJK' });
    request.flush({ data: answer });
    await fixture.whenStable();
  };

  beforeEach(async () => {
    TestBed.configureTestingModule(appTestingModule);
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(TicketValidator);
    await fixture.whenStable();
  });

  it('dice cuántas personas son, de qué tipo y que pida el documento', async () => {
    await read({
      resultado: 'valida',
      personas: 2,
      tipos: { adulto: 1, nino: 1 },
      asientos: ['A1', 'A2'],
      funcion: {
        titulo: 'Duna',
        clasificacion: '15+',
        fecha: '2030-01-01',
        hora: '18:00',
        sala: 'Sala 1',
        formato: '2D',
        idioma: 'doblada'
      }
    });
    expect(text()).toContain('Puede pasar');
    expect(text()).toContain('2 personas');
    expect(text()).toContain('1 adulto y 1 niño');
    expect(text()).toContain('Pide cédula o carné: desde 15 años');
  });

  it('cada rechazo tiene su título y su icono, no solo un color', async () => {
    const titles = {
      ya_usada: 'Ya se usó',
      temprano: 'Muy temprano',
      terminada: 'La función terminó',
      cancelada: 'Cancelada',
      falsa: 'Código falso'
    } as const;
    const icons = new Set<string>();
    for (const [resultado, title] of Object.entries(titles)) {
      await read({ resultado: resultado as keyof typeof titles, usadaEn: '2030-01-01T20:00:00Z' });
      expect(fixture.nativeElement.querySelector('.resultado h2').textContent).toBe(title);
      icons.add(fixture.nativeElement.querySelector('.resultado > i').className);
    }
    expect(icons.size).toBe(5);
  });
});
