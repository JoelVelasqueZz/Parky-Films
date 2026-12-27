import { ComponentFixture,TestBed } from '@angular/core/testing';

import { appTestingModule } from '../../../../testing/test-providers';
import { ComingSoonDetail } from './coming-soon-detail';

describe('ComingSoonDetail', () => {
  let component: ComingSoonDetail;
  let fixture: ComponentFixture<ComingSoonDetail>;

  beforeEach(async () => {
    await TestBed.configureTestingModule(appTestingModule)
    .compileComponents();

    fixture = TestBed.createComponent(ComingSoonDetail);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
