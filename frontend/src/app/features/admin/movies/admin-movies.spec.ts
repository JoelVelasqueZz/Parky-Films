import { TestBed } from '@angular/core/testing';
import { HttpTestingController } from '@angular/common/http/testing';

import { appTestingModule } from '../../../../testing/test-providers';
import { environment } from '../../../../environments/environment';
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
});
