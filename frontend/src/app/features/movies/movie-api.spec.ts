import { TestBed } from '@angular/core/testing';

import { appTestingModule } from '../../../testing/test-providers';
import { MovieApi } from './movie-api';

describe('MovieApi', () => {
  let service: MovieApi;

  beforeEach(() => {
    TestBed.configureTestingModule(appTestingModule);
    service = TestBed.inject(MovieApi);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});
