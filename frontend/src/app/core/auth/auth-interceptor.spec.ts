import type { Mock } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { HttpClient } from '@angular/common/http';
import { HttpTestingController } from '@angular/common/http/testing';
import { Router } from '@angular/router';

import { appTestingModule } from '../../../testing/test-providers';
import { environment } from '../../../environments/environment';
import { AuthService } from './auth-session';
import { PointsService } from '../../features/rewards/points-api';

const API = environment.apiUrl;
const usuario = { id: 1, nombre: 'Ana', email: 'ana@cine.test', role: 'cliente', avatar: '' };

describe('Sesión en el navegador', () => {
  let http: HttpClient;
  let servidor: HttpTestingController;
  let auth: AuthService;
  let navegar: Mock;

  const entrar = (token: string) => {
    auth.login('ana@cine.test', 'clave', true).subscribe();
    const peticion = servidor.expectOne(`${API}/auth/login`);
    expect(peticion.request.body.recordar).toBe(true);
    peticion.flush({ success: true, data: { token, user: usuario } });
  };
  const terminada = { status: 401, statusText: 'Unauthorized' };

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule(appTestingModule);
    http = TestBed.inject(HttpClient);
    servidor = TestBed.inject(HttpTestingController);
    auth = TestBed.inject(AuthService);
    navegar = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    entrar('uno');
  });
  afterEach(() => localStorage.clear());

  it('el token solo se envía a la API', () => {
    http.get(`${API}/orders`).subscribe();
    http.get('https://otro-sitio.test/datos').subscribe();
    http.get(`${API}.otro-sitio.test/datos`).subscribe();
    expect(servidor.expectOne(`${API}/orders`).request.headers.get('Authorization')).toBe('Bearer uno');
    expect(servidor.expectOne('https://otro-sitio.test/datos').request.headers.has('Authorization')).toBe(false);
    expect(servidor.expectOne(`${API}.otro-sitio.test/datos`).request.headers.has('Authorization')).toBe(false);
  });

  it('si el servidor cerró la sesión, sale y lleva al login', () => {
    http.get(`${API}/orders`).subscribe({ error: () => {} });
    servidor.expectOne(`${API}/orders`).flush({ code: 'SESSION_CLOSED' }, terminada);
    expect(auth.isLoggedIn()).toBe(false);
    expect(localStorage.getItem('auth_token')).toBeNull();
    expect(localStorage.getItem('redirectUrl')).toBe('/');
    expect(navegar).toHaveBeenCalledTimes(1);
    expect(navegar).toHaveBeenCalledWith(['/login']);
  });

  it('al vencer la sesión recuerda la página, aunque fallen varias peticiones', () => {
    TestBed.inject(PointsService).getUserPoints().subscribe();
    http.get(`${API}/rewards`).subscribe({ error: () => {} });
    servidor.match(`${API}/points`).forEach((p) => p.flush({ code: 'SESSION_CLOSED' }, terminada));
    servidor.expectOne(`${API}/rewards`).flush({ code: 'SESSION_CLOSED' }, terminada);
    expect(localStorage.getItem('redirectUrl')).toBe('/');
    expect(navegar).toHaveBeenCalledTimes(1);
    expect(navegar).toHaveBeenCalledWith(['/login']);
  });

  it('una contraseña actual equivocada no cierra la sesión', () => {
    let motivo = '';
    auth.changePassword('mala', 'nueva-clave', 'nueva-clave').subscribe({ error: (e) => motivo = e.message });
    const peticion = servidor.expectOne(`${API}/auth/change-password`);
    expect(peticion.request.method).toBe('PUT');
    peticion.flush({ error: 'Contraseña actual incorrecta' }, terminada);
    expect(motivo).toBe('Contraseña actual incorrecta');
    expect(auth.isLoggedIn()).toBe(true);
  });

  it('una respuesta tardía de la sesión anterior no cierra la nueva', () => {
    http.get(`${API}/orders`).subscribe({ error: () => {} });
    const tardia = servidor.expectOne(`${API}/orders`);
    auth.logout();
    expect(servidor.expectOne(`${API}/auth/logout`).request.headers.get('Authorization')).toBe('Bearer uno');
    entrar('dos');
    tardia.flush({ code: 'SESSION_CLOSED' }, terminada);
    expect(auth.getToken()).toBe('dos');
  });

  it('un fallo de conexión al verificar no cierra la sesión', () => {
    auth.verifyToken().subscribe();
    servidor.expectOne(`${API}/auth/verify`).error(new ProgressEvent('error'));
    expect(auth.isLoggedIn()).toBe(true);
  });

  it('si a un administrador le quitan el rol, el panel se cierra', () => {
    auth.actualizarUsuario({ role: 'admin' });
    vi.spyOn(TestBed.inject(Router), 'url', 'get').mockReturnValue('/admin/users');
    http.get(`${API}/users`).subscribe({ error: () => {} });
    http.get(`${API}/logs`).subscribe({ error: () => {} });
    const negada = { status: 403, statusText: 'Forbidden' };
    servidor.expectOne(`${API}/users`).flush({}, negada);
    servidor.expectOne(`${API}/logs`).flush({}, negada);
    servidor.expectOne(`${API}/auth/verify`).flush({ success: true, data: { user: usuario } });
    expect(auth.isAdmin()).toBe(false);
    expect(auth.isLoggedIn()).toBe(true);
    expect(navegar).toHaveBeenCalledTimes(1);
    expect(navegar).toHaveBeenCalledWith(['/home']);
  });
});
