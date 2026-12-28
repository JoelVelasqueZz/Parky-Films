import { TestModuleMetadata } from '@angular/core/testing';
import { provideHttpClientTesting } from '@angular/common/http/testing';

import { appConfig } from '../app/app.config';

// Las transiciones entre páginas cierran la pestaña de pruebas de Chrome, que corre dentro de un marco.
// Sin esta función, Angular navega igual pero sin el fundido.
Object.defineProperty(document, 'startViewTransition', { value: undefined, configurable: true });

/**
 * Configuración común de las pruebas: la real de la app (rutas e interceptor) con el
 * servidor simulado. Ninguna petición sale a la red.
 */
export const appTestingModule: TestModuleMetadata = {
  providers: [...appConfig.providers, provideHttpClientTesting()]
};
