import { TestBed } from '@angular/core/testing';

import { appTestingModule } from '../../../testing/test-providers';
import { AuthSession } from './auth-session';

describe('AuthSession', () => {
  let service: AuthSession;

  beforeEach(() => {
    TestBed.configureTestingModule(appTestingModule);
    service = TestBed.inject(AuthSession);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});
