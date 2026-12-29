import { HttpTestingController } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { appTestingModule } from '../../../../testing/test-providers';
import { Register } from './register';

describe('Register', () => {
  let fixture: ComponentFixture<Register>;
  let page: HTMLElement;

  const button = () => page.querySelector<HTMLButtonElement>('button[type="submit"]')!;
  const fill = async (selector: string, value: string) => {
    const field = page.querySelector<HTMLInputElement>(selector)!;
    field.value = value;
    field.dispatchEvent(new Event('input'));
    await fixture.whenStable();
  };
  const check = async (name: string) => {
    page.querySelector<HTMLInputElement>(`input[name="${name}"]`)!.click();
    await fixture.whenStable();
  };

  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule(appTestingModule).compileComponents();

    fixture = TestBed.createComponent(Register);
    page = fixture.nativeElement;
    fixture.autoDetectChanges();
    await fixture.whenStable();
  });

  it('no crea la cuenta sin aceptar los términos y declarar la edad, y envía las dos cosas', async () => {
    await fill('#nombre', 'Ana Paz');
    await fill('#email', 'ana@cine.test');
    await fill('#password', 'clave-segura-1');
    await fill('#confirmarPassword', 'clave-segura-1');
    await check('terminos');
    expect(button().disabled).toBe(true);

    await check('mayorDe15');
    button().click();

    const { body } = TestBed.inject(HttpTestingController).expectOne((req) =>
      req.url.endsWith('/auth/register')
    ).request;
    expect(body).toMatchObject({ aceptaTerminos: true, mayorDe15: true });
  });

  it('los textos legales se abren en sus páginas', () => {
    const links = Array.from(page.querySelectorAll('.terminos a'), (a) => a.getAttribute('href'));
    expect(links).toEqual(['/terminos', '/privacidad']);
  });
});
