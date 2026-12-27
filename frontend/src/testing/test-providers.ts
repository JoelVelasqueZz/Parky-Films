import { TestModuleMetadata } from '@angular/core/testing';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';

import { appConfig } from '../app/app.config';

// Las transiciones entre páginas cierran la pestaña de pruebas de Chrome, que corre dentro de un marco.
// Sin esta función, Angular navega igual pero sin el fundido.
(document as any).startViewTransition = undefined;

/**
 * Configuración común de las pruebas: la real de la app (rutas e interceptor) con el
 * servidor simulado. Ninguna petición sale a la red.
 */
export const appTestingModule: TestModuleMetadata = {
  providers: [...appConfig.providers, provideHttpClientTesting(), provideNoopAnimations()]
};
