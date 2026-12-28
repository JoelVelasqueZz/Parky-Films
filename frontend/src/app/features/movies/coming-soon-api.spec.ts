import { TestBed } from '@angular/core/testing';

import { appTestingModule } from '../../../testing/test-providers';
import { ComingSoonApi } from './coming-soon-api';

describe('ComingSoonApi', () => {
  let service: ComingSoonApi;

  beforeEach(() => {
    TestBed.configureTestingModule(appTestingModule);
    service = TestBed.inject(ComingSoonApi);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});
