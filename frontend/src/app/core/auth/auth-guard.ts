import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';

import { AuthSession } from './auth-session';
import { Toaster } from '../../shared/toast/toaster';

/** Deja pasar solo con sesión. Sin ella, recuerda la página pedida y lleva al login */
export const authGuard: CanActivateFn = (_route, state) => {
  const auth = inject(AuthSession);
  const router = inject(Router);
  const toast = inject(Toaster);

  auth.restoreSessionIfNeeded();
  if (auth.isLoggedIn()) return true;

  toast.showWarning('Debes iniciar sesión para seleccionar asientos y comprar entradas.');
  localStorage.setItem('redirectUrl', state.url);
  router.navigate(['/login']);
  return false;
};
