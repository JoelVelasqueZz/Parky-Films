import type { Mock } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, Router, RouterStateSnapshot } from '@angular/router';

import { Observable, firstValueFrom, of } from 'rxjs';

import { AuthSession } from './auth-session';
import { Toaster } from '../../shared/toast/toaster';
import { staffGuard } from './staff-guard';

describe('staffGuard', () => {
  let auth: Record<keyof Pick<AuthSession, 'isLoggedIn' | 'isStaff' | 'verifyToken'>, Mock>;
  let router: Record<keyof Pick<Router, 'navigate'>, Mock>;
  const enter = () =>
    TestBed.runInInjectionContext(() =>
      staffGuard({} as ActivatedRouteSnapshot, { url: '/empleado' } as RouterStateSnapshot)
    );

  beforeEach(() => {
    auth = { isLoggedIn: vi.fn(), isStaff: vi.fn(), verifyToken: vi.fn() };
    router = { navigate: vi.fn() };
    TestBed.configureTestingModule({
      providers: [
        { provide: AuthSession, useValue: auth },
        { provide: Router, useValue: router },
        { provide: Toaster, useValue: { showError: vi.fn() } }
      ]
    });
  });

  it('el personal entra', () => {
    auth.isStaff.mockReturnValue(true);
    expect(enter()).toBe(true);
    expect(router.navigate).not.toHaveBeenCalled();
  });

  it('un cliente no entra, aunque se consulte su rol otra vez', async () => {
    auth.isStaff.mockReturnValue(false);
    auth.isLoggedIn.mockReturnValue(true);
    auth.verifyToken.mockReturnValue(of(true));
    expect(await firstValueFrom(enter() as Observable<boolean>)).toBe(false);
    expect(router.navigate).toHaveBeenCalledWith(['/home']);
  });
});
