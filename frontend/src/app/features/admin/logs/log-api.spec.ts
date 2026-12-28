import { TestBed } from '@angular/core/testing';

import { appTestingModule } from '../../../../testing/test-providers';
import { LogApi } from './log-api';

describe('LogApi', () => {
  let service: LogApi;

  beforeEach(() => {
    TestBed.configureTestingModule(appTestingModule);
    service = TestBed.inject(LogApi);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});
