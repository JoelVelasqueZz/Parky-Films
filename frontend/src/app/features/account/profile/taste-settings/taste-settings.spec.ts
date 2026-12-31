import { HttpTestingController } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { environment } from '../../../../../environments/environment';
import { appTestingModule } from '../../../../../testing/test-providers';
import { TasteSettings } from './taste-settings';

describe('TasteSettings', () => {
  let fixture: ComponentFixture<TasteSettings>;
  let http: HttpTestingController;
  const element = () => fixture.nativeElement as HTMLElement;
  const chip = (name: string) =>
    [...element().querySelectorAll<HTMLButtonElement>('.chip')].find((button) => button.textContent?.trim() === name)!;
  const pressed = () =>
    [...element().querySelectorAll('.chip[aria-pressed="true"]')].map((button) => button.textContent?.trim());

  beforeEach(() => {
    TestBed.configureTestingModule(appTestingModule);
    fixture = TestBed.createComponent(TasteSettings);
    http = TestBed.inject(HttpTestingController);
    const answer = (path: string, data: unknown) =>
      http.expectOne((request) => request.url.replace(/\/$/, '') === `${environment.apiUrl}/${path}`).flush({ data });
    answer('account', { preferencias: { generos: ['Terror'], formato: '3D' } });
    answer('movies', [
      { id: 1, titulo: 'Duna', genero: 'Drama' },
      { id: 2, titulo: 'Otra', genero: 'Drama' }
    ]);
    answer('functions/catalog', { clasificaciones: [], idiomas: [], formatos: [{ id: '3D', nombre: '3D' }] });
    fixture.detectChanges();
  });

  it('muestra lo elegido, aunque hoy no haya películas de ese género', () => {
    expect(chip('Drama')).toBeTruthy();
    expect(pressed()).toEqual(['Terror', '3D']);
  });

  it('guarda los géneros y el formato que quedan marcados', () => {
    chip('Terror').click();
    chip('Drama').click();
    chip('Cualquiera').click();
    fixture.detectChanges();
    element().querySelector<HTMLButtonElement>('.btn-primary')!.click();
    const request = http.expectOne(`${environment.apiUrl}/account/preferences`);
    expect(request.request.body).toEqual({ generos: ['Drama'], formato: null });
  });
});
