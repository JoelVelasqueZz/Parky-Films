import { TestBed } from '@angular/core/testing';

import { appTestingModule } from '../../../testing/test-providers';
import { CartService } from './cart-store';

describe('CartService', () => {
  let service: CartService;

  beforeEach(() => {
    TestBed.configureTestingModule(appTestingModule);
    service = TestBed.inject(CartService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});
