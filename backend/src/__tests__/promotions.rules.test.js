/** Las cuentas de las promociones, sin base de datos */
const { PROMOTIONS, priceTickets, priceBar, worksNow } = require('../modules/promotions/promotions.rules');

const AJUSTES = { diaBarato: 2, diaBaratoDescuento: 30 };
const PORCENTAJES = { adulto: 100, nino: 75, tercera_edad: 50, discapacidad: 50 };
const TODAS = new Map([
  ['martes_cine', null],
  ['matine', null],
  ['domingo_familia', null],
  ['noche_dos', 7],
  ['miercoles_canguil', null],
  ['combo_entrada', null]
]);
// 2027-01-04 es lunes: el día n de la semana es 2027-01-0(3 + n)
const dia = (n) => `2027-01-${String(3 + n).padStart(2, '0')}`;
const entradas = (tipos, precio = 1000) => tipos.map((tipo) => ({ full: precio, fare: Math.round((precio * PORCENTAJES[tipo]) / 100) }));
const cobrar = (n, hora, formato, tipos, activas = TODAS) =>
  priceTickets({ fecha: dia(n), hora, formato }, entradas(tipos), activas, AJUSTES).map(({ price }) => price);

describe('entradas', () => {
  const CADA_TARIFA = ['adulto', 'nino', 'tercera_edad', 'discapacidad'];

  test('el martes en 2D cada una paga lo más barato entre su tarifa y el 30 %', () => {
    expect(cobrar(2, '20:00', '2D', CADA_TARIFA)).toEqual([700, 700, 500, 500]);
    expect(cobrar(2, '20:00', '3D', CADA_TARIFA)).toEqual([1000, 750, 500, 500]);
  });

  test('la matiné rebaja un 20 % de lunes a viernes, antes de las 14:00', () => {
    expect(cobrar(1, '13:59', 'IMAX', CADA_TARIFA)).toEqual([800, 750, 500, 500]);
    expect(cobrar(5, '11:00', '2D', ['adulto'])).toEqual([800]);
    expect(cobrar(1, '14:00', '2D', ['adulto'])).toEqual([1000]);
    expect(cobrar(6, '11:00', '2D', ['adulto'])).toEqual([1000]);
  });

  test('un martes por la mañana no se suman las dos: gana la mejor', () => {
    expect(cobrar(2, '11:00', '2D', ['adulto'])).toEqual([700]);
    expect(cobrar(2, '11:00', '3D', ['adulto'])).toEqual([800]);
  });

  test('el domingo, de cada cuatro es gratis la más barata y las demás conservan su tarifa', () => {
    expect(cobrar(7, '18:00', '3D', CADA_TARIFA)).toEqual([1000, 750, 0, 500]);
    expect(cobrar(7, '18:00', '2D', ['adulto', 'adulto', 'adulto'])).toEqual([1000, 1000, 1000]);
    expect(cobrar(7, '18:00', '2D', Array(8).fill('adulto')).filter((precio) => precio === 0)).toHaveLength(2);
  });

  test('ninguna combinación cobra más que la tarifa, ni suma dos descuentos en una entrada', () => {
    const tipos = Object.keys(PORCENTAJES);
    const grupos = (n) => (n === 0 ? [[]] : grupos(n - 1).flatMap((grupo) => tipos.map((tipo) => [...grupo, tipo])));
    const claves = ['martes_cine', 'matine', 'domingo_familia'];
    const conjuntos = Array.from({ length: 8 }, (_, i) => new Map(claves.filter((_, bit) => i & (1 << bit)).map((clave) => [clave, null])));
    let casos = 0;
    for (const grupo of [...grupos(1), ...grupos(2), ...grupos(3), ...grupos(4)]) {
      const tarifas = entradas(grupo).map(({ fare }) => fare);
      for (let n = 1; n <= 7; n++) {
        for (const hora of ['11:00', '14:00']) {
          for (const formato of ['2D', '3D']) {
            for (const activas of conjuntos) {
              const precios = cobrar(n, hora, formato, grupo, activas);
              const validos = precios.every((precio, i) => precio <= tarifas[i] && [0, 700, 800, tarifas[i]].includes(precio));
              if (!validos) throw new Error(`${grupo} día ${n} ${hora} ${formato} ${[...activas.keys()]}: ${precios}`);
              casos += 1;
            }
          }
        }
      }
    }
    expect(casos).toBe(340 * 7 * 2 * 2 * 8);
  });

  test('sin promociones o con un porcentaje de cero, cada una paga su tarifa', () => {
    expect(cobrar(2, '11:00', '2D', CADA_TARIFA, new Map())).toEqual([1000, 750, 500, 500]);
    const sinDia = priceTickets({ fecha: dia(2), hora: '20:00', formato: '2D' }, entradas(['adulto']), TODAS, { ...AJUSTES, diaBarato: 0 });
    expect(sinDia).toEqual([{ price: 1000, promotion: null }]);
  });
});

describe('bar', () => {
  const linea = (cambios) => ({ productId: 1, combo: false, category: 'Snacks', quantity: 1, full: 1000, price: 1000, ...cambios });
  const duo = (cambios) => linea({ productId: 7, combo: true, category: 'Combos', ...cambios });
  const canguil = (precio, cantidad = 1) => linea({ category: 'Palomitas', full: precio, price: precio, quantity: cantidad });
  const ahorros = (lineas, { tickets = 0, day = dia(1), active = TODAS } = {}) =>
    priceBar(lineas, { tickets, day, active }).map((linea) => linea.map(({ promotion, saving }) => `${promotion} ${saving}`));

  test('un combo para dos por cada dos entradas baja un 25 % y los demás, un 10 %', () => {
    expect(ahorros([duo()], { tickets: 1 })).toEqual([['combo_entrada 100']]);
    expect(ahorros([duo({ quantity: 2 })], { tickets: 3 })).toEqual([['noche_dos 250', 'combo_entrada 100']]);
    expect(ahorros([duo(), linea({ combo: true })], { tickets: 2 })).toEqual([['noche_dos 250'], ['combo_entrada 100']]);
    expect(ahorros([duo(), linea({ combo: true })])).toEqual([[], []]);
  });

  test('un combo que ya está rebajado no acumula: queda el mejor de los dos precios', () => {
    expect(ahorros([duo({ price: 900 })], { tickets: 2 })).toEqual([['noche_dos 150']]);
    expect(ahorros([duo({ price: 700 })], { tickets: 2 })).toEqual([[]]);
  });

  test('el miércoles, el segundo canguil cuesta la mitad: el más barato de cada par', () => {
    const miercoles = { day: dia(3) };
    expect(ahorros([canguil(600), canguil(400)], miercoles)).toEqual([[], ['miercoles_canguil 200']]);
    expect(ahorros([canguil(500, 3)], miercoles)).toEqual([['miercoles_canguil 250']]);
    expect(ahorros([canguil(500, 2)], { day: dia(4) })).toEqual([[]]);
    expect(ahorros([canguil(500), linea()], miercoles)).toEqual([[], []]);
  });
});

test('«vale hoy» mira el día y, en la matiné, también la hora', () => {
  const vale = (clave, momento) => worksNow(PROMOTIONS[clave].describe(AJUSTES), new Date(`${momento}:00`));
  expect(vale('matine', `${dia(4)}T13:59`)).toBe(true);
  expect(vale('matine', `${dia(4)}T14:00`)).toBe(false);
  expect(vale('matine', `${dia(6)}T10:00`)).toBe(false);
  expect(vale('domingo_familia', `${dia(7)}T23:00`)).toBe(true);
  expect(vale('combo_entrada', `${dia(1)}T23:00`)).toBe(true);
});
