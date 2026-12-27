import { TestBed } from '@angular/core/testing';

import { appTestingModule } from '../../../testing/test-providers';
import { OrderApi } from './order-api';

describe('OrderApi', () => {
  let service: OrderApi;

  beforeEach(() => {
    TestBed.configureTestingModule(appTestingModule);
    service = TestBed.inject(OrderApi);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});
