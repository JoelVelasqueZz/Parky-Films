import { TestBed } from '@angular/core/testing';

import { appTestingModule } from '../../../testing/test-providers';
import { PasswordResetApi } from './password-reset-api';

describe('PasswordResetApi', () => {
  let service: PasswordResetApi;

  beforeEach(() => {
    TestBed.configureTestingModule(appTestingModule);
    service = TestBed.inject(PasswordResetApi);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});
