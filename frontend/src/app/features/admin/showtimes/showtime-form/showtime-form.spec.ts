import { TestBed } from '@angular/core/testing';

import { appTestingModule } from '../../../../../testing/test-providers';
import { ShowtimeForm } from './showtime-form';

describe('ShowtimeForm', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule(appTestingModule).compileComponents();
  });

  afterEach(() => vi.useRealTimers());

  // En Ecuador, de noche ya es el día siguiente en UTC; al este de Greenwich pasa de madrugada
  it.each([
    ['de noche', 23],
    ['de madrugada', 0]
  ])('permite programar una función para hoy %s', (_, hour) => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2027, 0, 7, hour, 30));
    const fixture = TestBed.createComponent(ShowtimeForm);
    fixture.componentRef.setInput('movies', []);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('input[type="date"]').min).toBe('2027-01-07');
  });
});
