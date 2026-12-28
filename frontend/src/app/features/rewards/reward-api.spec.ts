import { TestBed } from '@angular/core/testing';

import { appTestingModule } from '../../../testing/test-providers';
import { RewardApi } from './reward-api';

describe('RewardApi', () => {
  let service: RewardApi;

  beforeEach(() => {
    TestBed.configureTestingModule(appTestingModule);
    service = TestBed.inject(RewardApi);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});
