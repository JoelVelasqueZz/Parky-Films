import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { ApplicationConfig, inject, provideAppInitializer, provideZoneChangeDetection } from '@angular/core';
import { provideRouter, withInMemoryScrolling, withViewTransitions } from '@angular/router';

import { routes } from './app.routes';
import { authInterceptor } from './core/auth/auth-interceptor';
import { Pricing } from './features/booking/pricing';

export const appConfig: ApplicationConfig = {
  providers: [
    provideZoneChangeDetection({ eventCoalescing: true }),
    provideRouter(
      routes,
      withInMemoryScrolling({ scrollPositionRestoration: 'top', anchorScrolling: 'enabled' }),
      withViewTransitions() // Fundido entre páginas; el póster viaja a su ficha
    ),
    provideHttpClient(withInterceptors([authInterceptor])),
    // Las tarifas se piden al abrir la app, sin esperar a que respondan
    provideAppInitializer(() => void inject(Pricing))
  ]
};
