import { TestBed } from '@angular/core/testing';

import { appTestingModule } from '../../../testing/test-providers';
import { Toaster } from './toaster';

describe('Toaster', () => {
  let service: Toaster;

  beforeEach(() => {
    TestBed.configureTestingModule(appTestingModule);
    service = TestBed.inject(Toaster);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});
