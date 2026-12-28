import { daysUntil, dateOnly } from './dates';

// Las fechas de la API llegan sin hora («2027-01-01»): al leerlas no pueden correrse al día anterior
describe('fechas de la API', () => {
  it('lee el mismo día que llega', () => {
    const fecha = dateOnly('2027-01-01');

    expect([fecha.getFullYear(), fecha.getMonth(), fecha.getDate()]).toEqual([2027, 0, 1]);
  });

  it('cuenta los días desde hoy', () => {
    const hoy = new Date();
    const enTresDias = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() + 3);
    const texto = [enTresDias.getFullYear(), enTresDias.getMonth() + 1, enTresDias.getDate()]
      .map((parte) => String(parte).padStart(2, '0'))
      .join('-');

    expect(daysUntil(texto)).toBe(3);
  });
});
