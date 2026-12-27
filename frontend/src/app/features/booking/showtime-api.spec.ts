import { TestBed } from '@angular/core/testing';

import { appTestingModule } from '../../../testing/test-providers';
import { ShowtimeApi } from './showtime-api';

describe('ShowtimeApi', () => {
  let service: ShowtimeApi;

  beforeEach(() => {
    TestBed.configureTestingModule(appTestingModule);
    service = TestBed.inject(ShowtimeApi);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});
