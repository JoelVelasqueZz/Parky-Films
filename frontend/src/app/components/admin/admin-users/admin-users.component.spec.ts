import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpTestingController } from '@angular/common/http/testing';

import { appTestingModule } from '../../../../testing/test-providers';
import { environment } from '../../../../environments/environment';
import { AuthService } from '../../../services/auth.service';
import { ToastService } from '../../../services/toast.service';
import { AdminUsersComponent } from './admin-users.component';

const API = environment.apiUrl;
const ana = { id: 2, nombre: 'Ana', email: 'ana@cine.test', role: 'cliente', avatar: '', is_active: true };
const luis = { id: 3, nombre: 'Luis', email: 'luis@cine.test', role: 'cliente', avatar: '', is_active: false };

describe('AdminUsersComponent', () => {
  let component: AdminUsersComponent;
  let fixture: ComponentFixture<AdminUsersComponent>;
  let servidor: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule(appTestingModule)
    .compileComponents();

    vi.spyOn(TestBed.inject(AuthService), 'isAdmin').mockReturnValue(true);
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    servidor = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(AdminUsersComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    servidor.expectOne(`${API}/users`).flush({ success: true, data: [ana, luis] });
    fixture.detectChanges();
  });

  // Vitest no retira por su cuenta el reemplazo de window.confirm
  afterEach(() => vi.restoreAllMocks());

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('muestra las cuentas inactivas y permite activarlas', () => {
    const filas = fixture.nativeElement.querySelectorAll('tbody tr');
    expect(filas.length).toBe(2);
    expect(filas[1].textContent).toContain('Inactivo');

    filas[1].querySelector('[aria-label="Activar cuenta"]').click();
    const peticion = servidor.expectOne(`${API}/users/3/status`);
    expect(peticion.request.body).toEqual({ activo: true });
    peticion.flush({ success: true, data: { ...luis, is_active: true } });
    expect(component.allUsers[1].isActive).toBe(true);
  });

  it('al editar, muestra el motivo si el servidor lo rechaza', () => {
    component.editUser(component.allUsers[0]);
    component.editForm.email = 'luis@cine.test';
    component.saveUser();
    servidor.expectOne(`${API}/users/2`).flush(
      { success: false, error: 'Ese correo no está disponible' }, { status: 409, statusText: 'Conflict' });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#userEditModal [role="alert"]').textContent).toContain('Ese correo no está disponible');
    expect(component.allUsers[0].email).toBe('ana@cine.test');
  });

  it('en las acciones masivas cuenta solo los que cambiaron y dice por qué falló el resto', () => {
    const toast = TestBed.inject(ToastService);
    const exito = vi.spyOn(toast, 'showSuccess').mockReturnValue(undefined);
    const error = vi.spyOn(toast, 'showError').mockReturnValue(undefined);
    component.selectedUsers = [2, 3];
    component.bulkChangeRole('admin');
    servidor.expectOne(`${API}/users/2`).flush({ error: 'No se pudo' }, { status: 409, statusText: 'Conflict' });
    servidor.expectOne(`${API}/users/3`).flush({ success: true, data: { ...luis, role: 'admin' } });
    expect(exito).toHaveBeenCalledTimes(1);
    expect(exito).toHaveBeenCalledWith('1 usuario(s) cambiados a admin');
    expect(error).toHaveBeenCalledTimes(1);
    expect(error).toHaveBeenCalledWith('No se pudo');
    expect(component.processing).toBe(false);
  });
});
