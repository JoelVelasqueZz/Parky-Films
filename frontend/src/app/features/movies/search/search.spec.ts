import { HttpTestingController } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute } from '@angular/router';
import { of } from 'rxjs';

import { appTestingModule } from '../../../../testing/test-providers';
import { Search } from './search';

describe('Search', () => {
  let component: Search;
  let fixture: ComponentFixture<Search>;

  beforeEach(async () => {
    await TestBed.configureTestingModule(appTestingModule)
      .overrideProvider(ActivatedRoute, { useValue: { params: of({ termino: 'coco' }) } })
      .compileComponents();

    fixture = TestBed.createComponent(Search);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('busca el término de la dirección', () => {
    expect(component).toBeTruthy();
    TestBed.inject(HttpTestingController).expectOne((req) => req.urlWithParams.includes('coco'));
  });
});
