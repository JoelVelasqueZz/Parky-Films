import { ComponentFixture, TestBed } from '@angular/core/testing';

import { appTestingModule } from '../../../testing/test-providers';
import { RegisterComponent } from './register.component';

describe('RegisterComponent', () => {
  let component: RegisterComponent;
  let fixture: ComponentFixture<RegisterComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule(appTestingModule)
    .compileComponents();

    fixture = TestBed.createComponent(RegisterComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('acepta un correo de cualquier dominio y rechaza los mal escritos', () => {
    expect(component.validarEmailAvanzado('ana@empresa.com.ec').valid).toBe(true);
    expect(component.validarEmailAvanzado('ana@empresa').valid).toBe(false);
  });
});
