import { TestBed } from '@angular/core/testing';

import { appTestingModule } from '../../../testing/test-providers';
import { UserApi } from './user-api';

describe('UserApi', () => {
  let service: UserApi;

  beforeEach(() => {
    TestBed.configureTestingModule(appTestingModule);
    service = TestBed.inject(UserApi);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});
