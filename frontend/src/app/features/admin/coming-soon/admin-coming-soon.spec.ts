import { ComponentFixture,TestBed } from '@angular/core/testing';

import { appTestingModule } from '../../../../testing/test-providers';
import { AdminComingSoon } from './admin-coming-soon';

describe('AdminComingSoon', () => {
  let component: AdminComingSoon;
  let fixture: ComponentFixture<AdminComingSoon>;

  beforeEach(async () => {
    await TestBed.configureTestingModule(appTestingModule)
    .compileComponents();

    fixture = TestBed.createComponent(AdminComingSoon);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
