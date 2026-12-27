// guards/admin.guard.ts
import { Injectable } from '@angular/core';
import { CanActivate, Router, ActivatedRouteSnapshot, RouterStateSnapshot } from '@angular/router';
import { Observable, map } from 'rxjs';
import { AuthService } from '../services/auth.service';
import { ToastService } from '../services/toast.service';

@Injectable({
  providedIn: 'root'
})
export class AdminGuard implements CanActivate {
  
  constructor(
    private authService: AuthService,
    private router: Router,
    private toastService: ToastService
  ) {}

  canActivate(
    route: ActivatedRouteSnapshot,
    state: RouterStateSnapshot
  ): boolean | Observable<boolean> {
    
    this.authService.restoreSessionIfNeeded();

    // Primero verificar si está logueado
    if (!this.authService.isLoggedIn()) {
      this.toastService.showWarning('Debes iniciar sesión para acceder a esta sección.');
      localStorage.setItem('redirectUrl', state.url);
      this.router.navigate(['/login']);
      return false;
    }
    
    if (this.authService.isAdmin()) return true;

    // El rol pudo cambiar desde que inició sesión: se consulta antes de negarle el paso
    return this.authService.verifyToken().pipe(map(() => {
      if (this.authService.isAdmin()) return true;
      if (this.authService.isLoggedIn()) {
        this.toastService.showError('Acceso denegado. Esta sección es solo para administradores.');
        this.router.navigate(['/home']);
      }
      return false;
    }));
  }
}
