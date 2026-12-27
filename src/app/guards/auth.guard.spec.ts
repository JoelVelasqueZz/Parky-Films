import type { Mock } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, Router, RouterStateSnapshot } from '@angular/router';

import { AuthService } from '../services/auth.service';
import { ToastService } from '../services/toast.service';
import { AuthGuard } from './auth.guard';

describe('AuthGuard', () => {
  let auth: Record<keyof Pick<AuthService, 'restoreSessionIfNeeded' | 'isLoggedIn' | 'isAdmin'>, Mock>;
  let router: Record<keyof Pick<Router, 'navigate'>, Mock>;
  let guard: AuthGuard;
  const enter = () => guard.canActivate({} as ActivatedRouteSnapshot, { url: '/checkout' } as RouterStateSnapshot);

  beforeEach(() => {
    localStorage.removeItem('redirectUrl');
    auth = { restoreSessionIfNeeded: vi.fn(), isLoggedIn: vi.fn(), isAdmin: vi.fn() };
    router = { navigate: vi.fn() };
    TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: auth },
        { provide: Router, useValue: router },
        { provide: ToastService, useValue: { showWarning: vi.fn(), showError: vi.fn() } }
      ]
    });
    guard = TestBed.inject(AuthGuard);
  });
  afterEach(() => localStorage.removeItem('redirectUrl'));

  it('sin sesión, envía al login y recuerda la página pedida', () => {
    auth.isLoggedIn.mockReturnValue(false);
    expect(enter()).toBe(false);
    expect(router.navigate).toHaveBeenCalledTimes(1);
    expect(router.navigate).toHaveBeenCalledWith(['/login']);
    expect(localStorage.getItem('redirectUrl')).toBe('/checkout');
  });

  it('con sesión, deja pasar', () => {
    auth.isLoggedIn.mockReturnValue(true);
    expect(enter()).toBe(true);
    expect(router.navigate).not.toHaveBeenCalled();
  });
});
