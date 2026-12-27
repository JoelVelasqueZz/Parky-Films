import { ComponentFixture,TestBed } from '@angular/core/testing';

import { appTestingModule } from '../../../../testing/test-providers';
import { AdminShowtimes } from './admin-showtimes';

describe('AdminShowtimes', () => {
  let component: AdminShowtimes;
  let fixture: ComponentFixture<AdminShowtimes>;

  beforeEach(async () => {
    await TestBed.configureTestingModule(appTestingModule)
    .compileComponents();

    fixture = TestBed.createComponent(AdminShowtimes);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
