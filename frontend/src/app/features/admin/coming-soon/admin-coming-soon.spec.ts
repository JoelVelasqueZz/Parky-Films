import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpTestingController } from '@angular/common/http/testing';
import { By } from '@angular/platform-browser';

import { appTestingModule } from '../../../../testing/test-providers';
import { environment } from '../../../../environments/environment';
import { Toaster } from '../../../shared/toast/toaster';
import { AdminComingSoon } from './admin-coming-soon';

describe('AdminComingSoon', () => {
  let component: AdminComingSoon;
  let fixture: ComponentFixture<AdminComingSoon>;

  beforeEach(async () => {
    await TestBed.configureTestingModule(appTestingModule).compileComponents();

    fixture = TestBed.createComponent(AdminComingSoon);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('si el servidor rechaza un estreno, dice el motivo y deja el formulario abierto', async () => {
    const server = TestBed.inject(HttpTestingController);
    server.expectOne(`${environment.apiUrl}/coming-soon`).flush({ data: [] });
    await fixture.whenStable();
    const buttons: HTMLButtonElement[] = [...fixture.nativeElement.querySelectorAll('button')];
    buttons.find((button) => button.textContent!.includes('Nuevo Estreno'))!.click();
    await fixture.whenStable();

    fixture.debugElement.query(By.css('app-release-form')).triggerEventHandler('saved', { titulo: 'Otro' });
    server.expectOne({ method: 'POST', url: `${environment.apiUrl}/coming-soon` }).flush(
      {
        code: 'INVALID_DATA',
        error: 'Datos de próximo estreno inválidos',
        fields: [{ field: 'fechaEstreno', message: 'La fecha de estreno debe ser futura' }]
      },
      { status: 400, statusText: 'Bad Request' }
    );
    await fixture.whenStable();

    const messages = TestBed.inject(Toaster)
      .toasts()
      .map((toast) => toast.message);
    expect(messages).toContain('La fecha de estreno debe ser futura');
    expect(fixture.nativeElement.querySelector('app-release-form')).not.toBeNull();
  });
});
