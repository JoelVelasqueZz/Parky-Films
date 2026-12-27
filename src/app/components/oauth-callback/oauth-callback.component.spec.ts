import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpTestingController, TestRequest } from '@angular/common/http/testing';
import { Router } from '@angular/router';

import { appTestingModule } from '../../../testing/test-providers';
import { environment } from '../../../environments/environment';
import { AuthService } from '../../services/auth.service';
import { OAuthCallbackComponent } from './oauth-callback.component';

const user = { id: 1, nombre: 'Ana', email: 'ana@gmail.com', role: 'cliente', avatar: '' };

describe('OAuthCallbackComponent', () => {
  let component: OAuthCallbackComponent;
  let fixture: ComponentFixture<OAuthCallbackComponent>;
  let peticion: TestRequest;
  let navegar: jasmine.Spy;
  const texto = () => { fixture.detectChanges(); return fixture.nativeElement.textContent; };

  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule(appTestingModule)
    .compileComponents();

    navegar = spyOn(TestBed.inject(Router), 'navigateByUrl').and.resolveTo(true);
    fixture = TestBed.createComponent(OAuthCallbackComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    peticion = TestBed.inject(HttpTestingController).expectOne(`${environment.apiUrl}/auth/oauth/complete`);
  });
  afterEach(() => localStorage.clear());

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('pide la sesión con la cookie y sigue a la página pedida', () => {
    localStorage.setItem('redirectUrl', '/order-history');
    expect(peticion.request.withCredentials).toBeTrue();
    peticion.flush({ data: { token: 'uno', user, contrasenaAnulada: false } });
    expect(TestBed.inject(AuthService).isLoggedIn()).toBeTrue();
    expect(navegar).toHaveBeenCalledOnceWith('/order-history');
  });

  it('si se anuló la contraseña, el aviso se queda hasta que la persona continúa', () => {
    peticion.flush({ data: { token: 'uno', user, contrasenaAnulada: true } });
    expect(texto()).toContain('Tu contraseña anterior dejó de servir');
    expect(navegar).not.toHaveBeenCalled();
    fixture.nativeElement.querySelector('button').click();
    expect(navegar).toHaveBeenCalledOnceWith('/home');
  });

  it('si no se puede completar, lo explica y ofrece volver al login', () => {
    peticion.flush({ error: 'No se pudo completar' }, { status: 401, statusText: 'Unauthorized' });
    expect(texto()).toContain('No se pudo completar');
    expect(TestBed.inject(AuthService).isLoggedIn()).toBeFalse();
  });
});
