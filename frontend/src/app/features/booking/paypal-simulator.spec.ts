import { TestBed } from '@angular/core/testing';

import { appTestingModule } from '../../../testing/test-providers';
import { PaypalSimulator } from './paypal-simulator';

describe('PaypalSimulator', () => {
  let service: PaypalSimulator;

  beforeEach(() => {
    TestBed.configureTestingModule(appTestingModule);
    service = TestBed.inject(PaypalSimulator);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('la ventana muestra el logo junto al nombre', async () => {
    const contenido = document.implementation.createHTMLDocument();
    const ventana = {
      closed: true,
      close: () => undefined,
      focus: () => undefined,
      document: { write: (html: string) => (contenido.documentElement.innerHTML = html), close: () => undefined }
    };
    vi.spyOn(window, 'open').mockReturnValue(ventana as unknown as Window);

    await service.pay({ total: 10 }).catch(() => undefined);

    const nombre = contenido.querySelector('.merchant-name')!;
    expect(nombre.textContent!.trim()).toBe('Parky Films');
    expect(nombre.querySelector('img')!.getAttribute('src')).toBe(new URL('parky.svg', document.baseURI).href);
  });
});
