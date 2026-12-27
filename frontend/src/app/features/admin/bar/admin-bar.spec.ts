import { ComponentFixture,TestBed } from '@angular/core/testing';

import { appTestingModule } from '../../../../testing/test-providers';
import { AdminBar } from './admin-bar';

describe('AdminBar', () => {
  let component: AdminBar;
  let fixture: ComponentFixture<AdminBar>;

  beforeEach(async () => {
    await TestBed.configureTestingModule(appTestingModule)
    .compileComponents();

    fixture = TestBed.createComponent(AdminBar);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
