import { toCsv } from './csv';

describe('toCsv', () => {
  it('una coma en la fecha no parte la columna', () => {
    expect(toCsv([['27 dic 2026, 10:30', 'a1b2', 4.5]])).toBe('"27 dic 2026, 10:30",a1b2,4.5');
  });

  it('duplica las comillas y conserva los saltos de línea dentro del valor', () => {
    expect(toCsv([['Sala "VIP"', 'uno\ndos'], ['x']])).toBe('"Sala ""VIP""","uno\ndos"\r\nx');
  });
});
