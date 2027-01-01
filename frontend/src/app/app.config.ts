import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { ApplicationConfig, inject, provideAppInitializer } from '@angular/core';
import {
  TitleStrategy,
  provideRouter,
  withInMemoryScrolling,
  withRouterConfig,
  withViewTransitions
} from '@angular/router';

import { routes } from './app.routes';
import { authInterceptor } from './core/auth/auth-interceptor';
import { PageTitle } from './core/page-title';
import { Pricing } from './features/booking/pricing';

export const appConfig: ApplicationConfig = {
  providers: [
    provideRouter(
      routes,
      withInMemoryScrolling({ scrollPositionRestoration: 'top', anchorScrolling: 'enabled' }),
      // Si alguien vuelve atrás y luego decide quedarse, el historial del navegador no se desordena
      withRouterConfig({ canceledNavigationResolution: 'computed' }),
      withViewTransitions() // Fundido entre páginas; el póster viaja a su ficha
    ),
    { provide: TitleStrategy, useExisting: PageTitle },
    provideHttpClient(withInterceptors([authInterceptor])),
    // Las tarifas se piden al abrir la app, sin esperar a que respondan
    provideAppInitializer(() => void inject(Pricing))
  ]
};
