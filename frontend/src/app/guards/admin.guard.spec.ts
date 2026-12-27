import type { Mock } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, Router, RouterStateSnapshot } from '@angular/router';

import { Observable, firstValueFrom, of } from 'rxjs';

import { AuthService } from '../services/auth.service';
import { ToastService } from '../services/toast.service';
import { AdminGuard } from './admin.guard';

describe('AdminGuard', () => {
  let auth: Record<keyof Pick<AuthService, 'restoreSessionIfNeeded' | 'isLoggedIn' | 'isAdmin' | 'verifyToken'>, Mock>;
  let router: Record<keyof Pick<Router, 'navigate'>, Mock>;
  let guard: AdminGuard;
  const enter = () => guard.canActivate({} as ActivatedRouteSnapshot, { url: '/admin' } as RouterStateSnapshot);

  beforeEach(() => {
    localStorage.removeItem('redirectUrl');
    auth = { restoreSessionIfNeeded: vi.fn(), isLoggedIn: vi.fn(), isAdmin: vi.fn(), verifyToken: vi.fn() };
    router = { navigate: vi.fn() };
    TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: auth },
        { provide: Router, useValue: router },
        { provide: ToastService, useValue: { showWarning: vi.fn(), showError: vi.fn() } }
      ]
    });
    guard = TestBed.inject(AdminGuard);
  });
  afterEach(() => localStorage.removeItem('redirectUrl'));

  it('sin sesión, envía al login y recuerda la página pedida', () => {
    auth.isLoggedIn.mockReturnValue(false);
    expect(enter()).toBe(false);
    expect(router.navigate).toHaveBeenCalledTimes(1);
    expect(router.navigate).toHaveBeenCalledWith(['/login']);
    expect(localStorage.getItem('redirectUrl')).toBe('/admin');
  });

  it('un cliente no entra al panel', async () => {
    auth.isLoggedIn.mockReturnValue(true);
    auth.isAdmin.mockReturnValue(false);
    auth.verifyToken.mockReturnValue(of(true));
    expect(await firstValueFrom(enter() as Observable<boolean>)).toBe(false);
    expect(router.navigate).toHaveBeenCalledTimes(1);
    expect(router.navigate).toHaveBeenCalledWith(['/home']);
  });

  it('un cliente que acaba de ser administrador entra sin volver a iniciar sesión', async () => {
    auth.isLoggedIn.mockReturnValue(true);
    auth.isAdmin.mockReturnValueOnce(false).mockReturnValueOnce(true);
    auth.verifyToken.mockReturnValue(of(true));
    expect(await firstValueFrom(enter() as Observable<boolean>)).toBe(true);
    expect(router.navigate).not.toHaveBeenCalled();
  });

  it('un administrador entra al panel', () => {
    auth.isLoggedIn.mockReturnValue(true);
    auth.isAdmin.mockReturnValue(true);
    expect(enter()).toBe(true);
    expect(router.navigate).not.toHaveBeenCalled();
  });
});
