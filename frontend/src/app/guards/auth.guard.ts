import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';

import { AuthService } from '../services/auth.service';
import { ToastService } from '../services/toast.service';

/** Deja pasar solo con sesión. Sin ella, recuerda la página pedida y lleva al login */
export const authGuard: CanActivateFn = (_route, state) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const toast = inject(ToastService);

  auth.restoreSessionIfNeeded();
  if (auth.isLoggedIn()) return true;

  toast.showWarning('Debes iniciar sesión para seleccionar asientos y comprar entradas.');
  localStorage.setItem('redirectUrl', state.url);
  router.navigate(['/login']);
  return false;
};
