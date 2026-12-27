import { ComponentFixture,TestBed } from '@angular/core/testing';

import { appTestingModule } from '../../../../testing/test-providers';
import { ActivityHistory } from './activity-history';

describe('ActivityHistory', () => {
  let component: ActivityHistory;
  let fixture: ComponentFixture<ActivityHistory>;

  beforeEach(async () => {
    await TestBed.configureTestingModule(appTestingModule)
    .compileComponents();

    fixture = TestBed.createComponent(ActivityHistory);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
