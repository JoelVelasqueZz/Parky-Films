import { TestBed } from '@angular/core/testing';

import { appTestingModule } from '../../testing/test-providers';
import { PaypalSimulationService } from './paypal-simulation.service';

describe('PaypalSimulationService', () => {
  let service: PaypalSimulationService;

  beforeEach(() => {
    TestBed.configureTestingModule(appTestingModule);
    service = TestBed.inject(PaypalSimulationService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('la ventana muestra el logo junto al nombre', async () => {
    const contenido = document.implementation.createHTMLDocument();
    const ventana = {
      closed: true,
      close: () => {},
      focus: () => {},
      document: { write: (html: string) => (contenido.documentElement.innerHTML = html), close: () => {} }
    };
    vi.spyOn(window, 'open').mockReturnValue(ventana as unknown as Window);

    await service.simulatePayPalRedirect({ total: 10 }).catch(() => {});

    const nombre = contenido.querySelector('.merchant-name')!;
    expect(nombre.textContent!.trim()).toBe('Parky Films');
    expect(nombre.querySelector('img')!.getAttribute('src')).toBe(new URL('parky.svg', document.baseURI).href);
  });
});
