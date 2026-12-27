import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, Router, RouterStateSnapshot } from '@angular/router';

import { Observable, firstValueFrom, of } from 'rxjs';

import { AuthService } from '../services/auth.service';
import { ToastService } from '../services/toast.service';
import { AdminGuard } from './admin.guard';

describe('AdminGuard', () => {
  let auth: jasmine.SpyObj<AuthService>;
  let router: jasmine.SpyObj<Router>;
  let guard: AdminGuard;
  const enter = () => guard.canActivate({} as ActivatedRouteSnapshot, { url: '/admin' } as RouterStateSnapshot);

  beforeEach(() => {
    localStorage.removeItem('redirectUrl');
    auth = jasmine.createSpyObj<AuthService>('AuthService', ['restoreSessionIfNeeded', 'isLoggedIn', 'isAdmin', 'verifyToken']);
    router = jasmine.createSpyObj<Router>('Router', ['navigate']);
    TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: auth },
        { provide: Router, useValue: router },
        { provide: ToastService, useValue: jasmine.createSpyObj('ToastService', ['showWarning', 'showError']) }
      ]
    });
    guard = TestBed.inject(AdminGuard);
  });
  afterEach(() => localStorage.removeItem('redirectUrl'));

  it('sin sesión, envía al login y recuerda la página pedida', () => {
    auth.isLoggedIn.and.returnValue(false);
    expect(enter()).toBeFalse();
    expect(router.navigate).toHaveBeenCalledOnceWith(['/login']);
    expect(localStorage.getItem('redirectUrl')).toBe('/admin');
  });

  it('un cliente no entra al panel', async () => {
    auth.isLoggedIn.and.returnValue(true);
    auth.isAdmin.and.returnValue(false);
    auth.verifyToken.and.returnValue(of(true));
    expect(await firstValueFrom(enter() as Observable<boolean>)).toBeFalse();
    expect(router.navigate).toHaveBeenCalledOnceWith(['/home']);
  });

  it('un cliente que acaba de ser administrador entra sin volver a iniciar sesión', async () => {
    auth.isLoggedIn.and.returnValue(true);
    auth.isAdmin.and.returnValues(false, true);
    auth.verifyToken.and.returnValue(of(true));
    expect(await firstValueFrom(enter() as Observable<boolean>)).toBeTrue();
    expect(router.navigate).not.toHaveBeenCalled();
  });

  it('un administrador entra al panel', () => {
    auth.isLoggedIn.and.returnValue(true);
    auth.isAdmin.and.returnValue(true);
    expect(enter()).toBeTrue();
    expect(router.navigate).not.toHaveBeenCalled();
  });
});
