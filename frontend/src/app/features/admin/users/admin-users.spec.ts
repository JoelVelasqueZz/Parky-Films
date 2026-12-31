import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpTestingController } from '@angular/common/http/testing';

import { appTestingModule } from '../../../../testing/test-providers';
import { environment } from '../../../../environments/environment';
import { Toaster } from '../../../shared/toast/toaster';
import { Confirmer } from '../../../shared/confirm/confirmer';
import { AdminUsers } from './admin-users';

const API = environment.apiUrl;
const ana = { id: 2, nombre: 'Ana', email: 'ana@cine.test', role: 'cliente', avatar: '', isActive: true };
const luis = { id: 3, nombre: 'Luis', email: 'luis@cine.test', role: 'cliente', avatar: '', isActive: false };

describe('AdminUsers', () => {
  let fixture: ComponentFixture<AdminUsers>;
  let servidor: HttpTestingController;
  let page: HTMLElement;

  const rows = () => page.querySelectorAll<HTMLTableRowElement>('tbody tr');
  const button = (text: string) =>
    [...page.querySelectorAll('button')].find((item) => item.textContent?.trim() === text)!;

  /** La acción sigue cuando se responde a la pregunta */
  const answered = () => new Promise((resolve) => setTimeout(resolve));

  beforeEach(async () => {
    await TestBed.configureTestingModule(appTestingModule).compileComponents();

    vi.spyOn(TestBed.inject(Confirmer), 'ask').mockResolvedValue(true);
    servidor = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(AdminUsers);
    page = fixture.nativeElement;
    fixture.detectChanges();
    servidor.expectOne(`${API}/users`).flush({ data: [ana, luis] });
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(fixture.componentInstance).toBeTruthy();
  });

  it('muestra las cuentas inactivas y permite activarlas', async () => {
    expect(rows().length).toBe(2);
    expect(rows()[1].textContent).toContain('Inactivo');

    rows()[1].querySelector<HTMLButtonElement>('[aria-label="Activar cuenta"]')!.click();
    await answered();
    const peticion = servidor.expectOne(`${API}/users/3/status`);
    expect(peticion.request.body).toEqual({ activo: true });
    peticion.flush({ data: { ...luis, isActive: true } });
    fixture.detectChanges();
    expect(rows()[1].textContent).not.toContain('Inactivo');
  });

  it('permite dar el rol empleado y no lo muestra hasta que el servidor confirma', async () => {
    const rol = () => rows()[0].querySelector<HTMLSelectElement>('[aria-label="Rol de Ana"]')!;
    rol().value = 'empleado';
    rol().dispatchEvent(new Event('change'));
    expect(rol().value).toBe('cliente');
    await answered();

    const peticion = servidor.expectOne(`${API}/users/2`);
    expect(peticion.request.body).toEqual({ role: 'empleado' });
    peticion.flush({ data: { ...ana, role: 'empleado' } });
    fixture.detectChanges();
    expect(rol().value).toBe('empleado');
  });

  it('al editar, muestra el motivo si el servidor lo rechaza', async () => {
    rows()[0].querySelector<HTMLButtonElement>('[aria-label="Editar usuario"]')!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    const email = page.querySelector<HTMLInputElement>('#editEmail')!;
    email.value = 'luis@cine.test';
    email.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    page.querySelector<HTMLButtonElement>('#userEditModal [type="submit"]')!.click();

    const peticion = servidor.expectOne(`${API}/users/2`);
    expect(peticion.request.body.email).toBe('luis@cine.test');
    peticion.flush(
      { code: 'EMAIL_TAKEN', error: 'Ese correo no está disponible' },
      { status: 409, statusText: 'Conflict' }
    );
    fixture.detectChanges();
    expect(page.querySelector('#userEditModal [role="alert"]')!.textContent).toContain('Ese correo no está disponible');
    expect(rows()[0].textContent).toContain('ana@cine.test');
  });

  it('en las acciones masivas cuenta solo los que cambiaron y dice por qué falló el resto', async () => {
    const toast = TestBed.inject(Toaster);
    const exito = vi.spyOn(toast, 'showSuccess').mockReturnValue(undefined);
    const error = vi.spyOn(toast, 'showError').mockReturnValue(undefined);
    page.querySelector<HTMLInputElement>('thead input[type="checkbox"]')!.click();
    fixture.detectChanges();
    button('Hacer Admin').click();
    await answered();

    servidor.expectOne(`${API}/users/2`).flush({ error: 'No se pudo' }, { status: 409, statusText: 'Conflict' });
    servidor.expectOne(`${API}/users/3`).flush({ data: { ...luis, role: 'admin' } });
    fixture.detectChanges();
    expect(exito).toHaveBeenCalledTimes(1);
    expect(exito).toHaveBeenCalledWith('1 usuario(s) cambiados a admin');
    expect(error).toHaveBeenCalledTimes(1);
    expect(error).toHaveBeenCalledWith('No se pudo');
    expect(rows()[0].querySelector<HTMLButtonElement>('[aria-label="Editar usuario"]')!.disabled).toBe(false);
  });

  it('si no hay conexión, no dice que no hay usuarios y deja reintentar', () => {
    button('Actualizar').click();
    servidor.expectOne(`${API}/users`).error(new ProgressEvent('error'));
    fixture.detectChanges();
    expect(page.textContent).toContain('No se pudieron cargar los usuarios');
    expect(page.textContent).not.toContain('No hay usuarios registrados');

    button('Reintentar').click();
    servidor.expectOne(`${API}/users`).flush({ data: [ana] });
    fixture.detectChanges();
    expect(rows().length).toBe(1);
    expect(page.textContent).not.toContain('No se pudieron cargar los usuarios');
  });
});
