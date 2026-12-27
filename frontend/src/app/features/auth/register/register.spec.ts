import { ComponentFixture,TestBed } from '@angular/core/testing';

import { appTestingModule } from '../../../../testing/test-providers';
import { Register } from './register';

describe('Register', () => {
  let component: Register;
  let fixture: ComponentFixture<Register>;

  beforeEach(async () => {
    await TestBed.configureTestingModule(appTestingModule)
    .compileComponents();

    fixture = TestBed.createComponent(Register);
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
