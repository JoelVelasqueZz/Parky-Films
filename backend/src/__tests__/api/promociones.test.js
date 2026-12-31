/** Las promociones en una compra de verdad: lo que se ve antes de pagar es lo que se cobra y lo que queda guardado */
const { randomUUID } = require('crypto');
const { crearEntorno } = require('./entorno');

describe('Promociones', () => {
  let e;
  let duo;
  let canguil;
  const DIA = 24 * 60 * 60 * 1000;
  const fecha = (instante) => new Date(instante).toLocaleDateString('en-CA', { timeZone: 'America/Guayaquil' });
  /** La próxima fecha, desde mañana, que cae en ese día de la semana (1 lunes … 7 domingo) */
  const proximo = (n) =>
    Array.from({ length: 7 }, (_, i) => fecha(Date.now() + (i + 1) * DIA)).find((dia) => (new Date(`${dia}T00:00:00Z`).getUTCDay() || 7) === n);

  beforeAll(async () => {
    e = await crearEntorno();
    const producto = async (nombre, precio, categoria, combo) =>
      (await e.query('INSERT INTO productos_bar (nombre, precio, categoria, es_combo) VALUES ($1, $2, $3, $4) RETURNING id', [nombre, precio, categoria, combo]))
        .rows[0].id;
    duo = await producto('Combo para dos', 12, 'Combos', true);
    canguil = await producto('Canguil', 4, 'Palomitas', false);
  });
  beforeEach(async () => {
    for (const { id } of Object.values(e.usuarios)) require('../../shared/middleware/limits').compra.resetKey(String(id));
    await e.query('TRUNCATE ordenes, pagos, reservas CASCADE');
    await e.query('UPDATE promociones SET activa = true, producto_id = NULL');
    await e.query("UPDATE promociones SET producto_id = $1 WHERE clave = 'noche_dos'", [duo]);
  });
  afterAll(() => e.cerrar());

  /** Una función de $10 con los asientos ya reservados, uno por tipo */
  const reservar = async (tipos, { dia = proximo(4), hora = '20:00', formato = '2D' } = {}) => {
    const { id: funcionId } = (
      await e.query(
        `INSERT INTO funciones_cine (pelicula_id, fecha, hora, sala, precio, formato, asientos_disponibles)
         VALUES ($1, $2, $3, 'Sala 4', 10, $4, 20) RETURNING id`,
        [e.ids.pelicula, dia, hora, formato]
      )
    ).rows[0];
    const { rows } = await e.query("INSERT INTO asientos (funcion_id, fila, numero, precio) SELECT $1, 'B', n, 10 FROM generate_series(1, $2) n RETURNING id", [
      funcionId,
      tipos.length
    ]);
    const asientos = tipos.map((tipoEntrada, i) => ({ asientoId: rows[i].id, tipoEntrada }));
    return (await e.pedir('post', '/holds', 'cliente', { funcionId, asientos })).body.data.id;
  };
  const cotizar = async (compra) => (await e.pedir('post', '/checkout/quote', 'cliente', compra)).body.data;
  const pagar = (compra) =>
    e.pedir('post', '/checkout/payments', 'cliente', {
      clave: randomUUID(),
      metodo: 'tarjeta',
      tarjeta: 'aprobada',
      cliente: { nombre: 'Ana Prueba', email: 'ana@cine.test' },
      ...compra
    });

  test('la tercera edad y la discapacidad conservan su 50 % el martes, y no se suma el 30 %', async () => {
    const reservaId = await reservar(['adulto', 'nino', 'tercera_edad', 'discapacidad'], { dia: proximo(2) });
    const compra = await cotizar({ reservaId });
    expect(compra.entradas.map(({ precioNormal, precio }) => [precioNormal, precio])).toEqual([[10, 7], [7.5, 7], [5, 5], [5, 5]]);
    expect(compra.promociones).toEqual([{ clave: 'martes_cine', nombre: 'Martes de cine', ahorro: 3.5 }]);
    expect(compra.subtotal).toBe(24);
  });

  test('un grupo solo con tarifas reducidas paga lo mismo un martes que otro día', async () => {
    const martes = await cotizar({ reservaId: await reservar(['tercera_edad', 'discapacidad'], { dia: proximo(2), hora: '11:00' }) });
    const jueves = await cotizar({ reservaId: await reservar(['tercera_edad', 'discapacidad']) });
    expect([martes.total, martes.promociones]).toEqual([jueves.total, []]);
  });

  test('lo que se ve es lo que se cobra, se guarda y sale en la compra', async () => {
    const productos = [{ productoId: duo, cantidad: 1 }];
    const compra = { reservaId: await reservar(['adulto', 'adulto', 'nino', 'tercera_edad'], { dia: proximo(7) }), productos };
    const vista = await cotizar(compra);
    // 10 + 10 + 7.5 + 0 y el combo de 12 a 9
    expect(vista.subtotal).toBe(36.5);
    expect(vista.promociones).toEqual([
      { clave: 'domingo_familia', nombre: 'Domingo en familia', ahorro: 5 },
      { clave: 'noche_dos', nombre: 'Noche para dos', ahorro: 3 }
    ]);
    expect(vista.productos[0]).toMatchObject({ precioUnitario: 12, subtotalNormal: 12, subtotal: 9 });

    const { status, body } = await pagar({ ...compra, totalEsperado: vista.total });
    expect([status, body.data.total]).toEqual([201, vista.total]);
    const orden = (await e.pedir('get', `/orders/${body.data.ordenId}`, 'cliente')).body.data;
    expect(orden).toMatchObject({ subtotal: 36.5, total: vista.total, promociones: vista.promociones });
    expect(orden.itemsBar[0].subtotal).toBe(9);
    const { rows } = await e.query('SELECT SUM(precio) AS total FROM entradas');
    expect(rows[0].total).toBe(27.5);
  });

  test('el canguil del miércoles depende del día de retiro', async () => {
    const productos = [{ productoId: canguil, cantidad: 2 }];
    const miercoles = await cotizar({ productos, retiro: proximo(3) });
    expect(miercoles.subtotal).toBe(6);
    expect((await cotizar({ productos, retiro: proximo(4) })).subtotal).toBe(8);
    const pago = await pagar({ productos, retiro: proximo(3), totalEsperado: miercoles.total });
    expect([pago.status, pago.body.data.total]).toEqual([201, miercoles.total]);
  });

  test('si la promoción se apaga entre ver el precio y pagar, avisa y no cobra', async () => {
    const reservaId = await reservar(['adulto'], { dia: proximo(2) });
    const { total } = await cotizar({ reservaId });
    expect((await e.pedir('put', '/promotions/martes_cine', 'admin', { activa: false })).body.data.activa).toBe(false);
    const res = await pagar({ reservaId, totalEsperado: total });
    expect([res.status, res.body.code]).toEqual([409, 'PRICE_CHANGED']);
    expect((await cotizar({ reservaId })).promociones).toEqual([]);
  });

  test('la lista pública solo trae lo que se puede usar', async () => {
    const claves = async () => (await e.pedir('get', '/promotions')).body.data.map((promocion) => promocion.clave);
    expect(await claves()).toHaveLength(6);
    await e.pedir('put', '/promotions/matine', 'admin', { activa: false });
    await e.query('UPDATE productos_bar SET disponible = false WHERE id = $1', [duo]);
    expect(await claves()).toEqual(['martes_cine', 'domingo_familia', 'miercoles_canguil', 'combo_entrada']);
    await e.query('UPDATE productos_bar SET disponible = true, es_combo = false WHERE id = $1', [duo]);
    expect(await claves()).not.toContain('noche_dos');
    await e.query('UPDATE productos_bar SET es_combo = true WHERE id = $1', [duo]);
    expect(await claves()).toContain('noche_dos');
  });

  test('solo un combo puede llevar «Noche para dos»', async () => {
    const elegir = async (clave, productoId) => (await e.pedir('put', `/promotions/${clave}`, 'admin', { productoId })).status;
    expect(await elegir('noche_dos', canguil)).toBe(400);
    expect(await elegir('matine', duo)).toBe(400);
    expect(await elegir('noche_dos', duo)).toBe(200);
    expect(await elegir('no_existe', duo)).toBe(404);
  });
});
