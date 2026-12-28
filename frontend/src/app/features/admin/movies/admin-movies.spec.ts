import { TestBed } from '@angular/core/testing';
import { HttpTestingController } from '@angular/common/http/testing';
import { By } from '@angular/platform-browser';

import { appTestingModule } from '../../../../testing/test-providers';
import { environment } from '../../../../environments/environment';
import { Toaster } from '../../../shared/toast/toaster';
import { AdminMovies } from './admin-movies';

describe('AdminMovies', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule(appTestingModule).compileComponents();
  });

  it('no repite las tarjetas de resumen al volver a comprobar la pantalla', () => {
    const fixture = TestBed.createComponent(AdminMovies);
    fixture.detectChanges();
    TestBed.inject(HttpTestingController).expectOne(`${environment.apiUrl}/movies`).flush({ data: [] });
    fixture.detectChanges();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelectorAll('.stat-card').length).toBe(4);
  });

  it('si el servidor rechaza una película, dice el motivo y deja el formulario abierto', async () => {
    const fixture = TestBed.createComponent(AdminMovies);
    const server = TestBed.inject(HttpTestingController);
    server.expectOne(`${environment.apiUrl}/movies`).flush({ data: [] });
    await fixture.whenStable();
    const buttons: HTMLButtonElement[] = [...fixture.nativeElement.querySelectorAll('button')];
    buttons.find((button) => button.textContent!.includes('Nueva Película'))!.click();
    await fixture.whenStable();

    fixture.debugElement.query(By.css('app-movie-form')).triggerEventHandler('saved', { titulo: 'Otra' });
    server.expectOne({ method: 'POST', url: `${environment.apiUrl}/movies` }).flush(
      {
        code: 'INVALID_DATA',
        error: 'Datos de entrada inválidos',
        fields: [{ field: 'anio', message: 'El año debe estar entre 1888 y 2100' }]
      },
      { status: 400, statusText: 'Bad Request' }
    );
    await fixture.whenStable();

    const messages = TestBed.inject(Toaster)
      .toasts()
      .map((toast) => toast.message);
    expect(messages).toContain('El año debe estar entre 1888 y 2100');
    expect(fixture.nativeElement.querySelector('app-movie-form')).not.toBeNull();
  });
});
