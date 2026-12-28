import { emailProblem } from './validation';

describe('validaciones de acceso', () => {
  it('acepta un correo de cualquier dominio y rechaza los mal escritos', () => {
    expect(emailProblem('ana@empresa.com.ec')).toBeNull();
    expect(emailProblem('ana@empresa')).not.toBeNull();
  });
});
