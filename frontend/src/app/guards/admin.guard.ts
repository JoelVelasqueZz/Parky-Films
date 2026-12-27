import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { map } from 'rxjs';

import { AuthService } from '../services/auth.service';
import { ToastService } from '../services/toast.service';

/** Deja pasar solo a los administradores */
export const adminGuard: CanActivateFn = (_route, state) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const toast = inject(ToastService);

  auth.restoreSessionIfNeeded();
  if (!auth.isLoggedIn()) {
    toast.showWarning('Debes iniciar sesión para acceder a esta sección.');
    localStorage.setItem('redirectUrl', state.url);
    router.navigate(['/login']);
    return false;
  }

  if (auth.isAdmin()) return true;

  // El rol pudo cambiar desde que inició sesión: se consulta antes de negarle el paso
  return auth.verifyToken().pipe(
    map(() => {
      if (auth.isAdmin()) return true;
      if (auth.isLoggedIn()) {
        toast.showError('Acceso denegado. Esta sección es solo para administradores.');
        router.navigate(['/home']);
      }
      return false;
    })
  );
};
