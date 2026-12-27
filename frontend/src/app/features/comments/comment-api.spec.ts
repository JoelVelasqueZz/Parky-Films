import { TestBed } from '@angular/core/testing';

import { appTestingModule } from '../../../testing/test-providers';
import { CommentApi } from './comment-api';

describe('CommentApi', () => {
  let service: CommentApi;

  beforeEach(() => {
    TestBed.configureTestingModule(appTestingModule);
    service = TestBed.inject(CommentApi);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});
