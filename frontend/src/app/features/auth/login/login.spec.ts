import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpTestingController } from '@angular/common/http/testing';

import { appTestingModule } from '../../../../testing/test-providers';
import { environment } from '../../../../environments/environment';
import { Login } from './login';

describe('Login', () => {
  let component: Login;
  let fixture: ComponentFixture<Login>;

  beforeEach(async () => {
    await TestBed.configureTestingModule(appTestingModule).compileComponents();

    fixture = TestBed.createComponent(Login);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('solo ofrece Google si el servidor lo tiene configurado', () => {
    const boton = () => {
      fixture.detectChanges();
      return fixture.nativeElement.querySelector('.google');
    };
    const peticion = TestBed.inject(HttpTestingController).expectOne(`${environment.apiUrl}/auth/providers`);
    expect(boton()).toBeNull();
    peticion.flush({ success: true, data: { google: true } });
    expect(boton()).not.toBeNull();
  });
});
