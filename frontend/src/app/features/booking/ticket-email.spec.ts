import { TestBed } from '@angular/core/testing';

import { appTestingModule } from '../../../testing/test-providers';
import { TicketEmail } from './ticket-email';

describe('TicketEmail', () => {
  let service: TicketEmail;

  beforeEach(() => {
    TestBed.configureTestingModule(appTestingModule);
    service = TestBed.inject(TicketEmail);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});
