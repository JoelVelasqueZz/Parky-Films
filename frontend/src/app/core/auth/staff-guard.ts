import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { map } from 'rxjs';

import { AuthSession } from './auth-session';
import { Toaster } from '../../shared/toast/toaster';

/** Deja pasar al personal del cine: empleados y administradores */
export const staffGuard: CanActivateFn = () => {
  const auth = inject(AuthSession);
  const router = inject(Router);
  const toast = inject(Toaster);

  if (auth.isStaff()) return true;

  // El rol pudo cambiar desde que inició sesión: se consulta antes de negarle el paso
  return auth.verifyToken().pipe(
    map(() => {
      if (auth.isStaff()) return true;
      if (auth.isLoggedIn()) {
        toast.showError('Acceso denegado. Esta sección es del personal del cine.');
        router.navigate(['/home']);
      }
      return false;
    })
  );
};
