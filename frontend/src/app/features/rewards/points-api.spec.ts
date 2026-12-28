import { TestBed } from '@angular/core/testing';

import { appTestingModule } from '../../../testing/test-providers';
import { PointsApi } from './points-api';

describe('PointsApi', () => {
  let service: PointsApi;

  beforeEach(() => {
    TestBed.configureTestingModule(appTestingModule);
    service = TestBed.inject(PointsApi);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});
