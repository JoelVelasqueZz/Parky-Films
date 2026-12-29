import { HttpTestingController } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { appTestingModule } from '../../../testing/test-providers';
import { SupportPage } from './support-page';

describe('SupportPage', () => {
  let fixture: ComponentFixture<SupportPage>;
  let page: HTMLElement;

  const fill = async (selector: string, value: string) => {
    const field = page.querySelector<HTMLInputElement>(selector)!;
    field.value = value;
    field.dispatchEvent(new Event('input'));
    await fixture.whenStable();
  };

  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule(appTestingModule).compileComponents();

    fixture = TestBed.createComponent(SupportPage);
    page = fixture.nativeElement;
    fixture.autoDetectChanges();
    await fixture.whenStable();
  });

  it('envía la solicitud sin tener cuenta y muestra los números como ficticios, sin enlace', async () => {
    await fill('#soporte-nombre', 'Ana Paz');
    await fill('#soporte-correo', 'ana@cine.test');
    await fill('#soporte-mensaje', 'Quiero saber qué datos tienen de mí');
    page.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();

    const request = TestBed.inject(HttpTestingController).expectOne((req) => req.url.endsWith('/support'));
    expect(request.request.body).toMatchObject({ motivo: 'consulta', correo: 'ana@cine.test' });
    request.flush({ data: { id: 1 } });
    await fixture.whenStable();

    expect(page.textContent).toContain('Recibimos tu mensaje');
    expect(page.querySelector('.contacto a')).toBeNull();
    expect(page.querySelector('.contacto')!.textContent).toContain('ficticio');
  });
});
