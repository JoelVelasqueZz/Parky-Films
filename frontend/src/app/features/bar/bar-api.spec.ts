import { TestBed } from '@angular/core/testing';

import { appTestingModule } from '../../../testing/test-providers';
import { BarApi } from './bar-api';

describe('BarApi', () => {
  let service: BarApi;

  beforeEach(() => {
    TestBed.configureTestingModule(appTestingModule);
    service = TestBed.inject(BarApi);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});
