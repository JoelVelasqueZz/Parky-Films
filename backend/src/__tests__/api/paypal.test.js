/** Pago con PayPal contra un PayPal simulado: estas pruebas nunca salen a internet */
const { randomUUID } = require('crypto');
const { crearEntorno } = require('./entorno');

describe('PayPal', () => {
  let e;
  let asientoId;
  let ordenes; // las órdenes del PayPal simulado
  let llamadas;
  let fallo; // cómo falla la próxima captura

  const responder = (cuerpo, status = 200) => new Response(JSON.stringify(cuerpo), { status });
  const errorDe = (issue) => responder({ name: 'UNPROCESSABLE_ENTITY', details: [{ issue }] }, 422);
  const cobrar = (orden, estado = 'COMPLETED') => {
    orden.status = 'COMPLETED';
    orden.payer = { payer_id: 'COMPRADOR' };
    orden.cobros += 1;
    orden.purchase_units[0].payments = {
      captures: [{ id: `CAP-${orden.id}`, status: estado, amount: orden.purchase_units[0].amount }]
    };
    return orden;
  };

  const paypalSimulado = async (url, { method, headers, body }) => {
    const { origin, pathname } = new URL(url);
    expect(origin).toBe('https://api-m.sandbox.paypal.com');
    if (pathname === '/v1/oauth2/token') return responder({ access_token: 'token', expires_in: 3600 });
    const datos = body ? JSON.parse(body) : null;
    llamadas.push({ method, pathname, datos, requestId: headers['PayPal-Request-Id'] });

    if (pathname === '/v2/checkout/orders') {
      const id = `ORDEN${ordenes.size + 1}`;
      ordenes.set(id, { id, status: 'CREATED', cobros: 0, purchase_units: datos.purchase_units });
      return responder({ id, status: 'CREATED' }, 201);
    }
    if (pathname.endsWith('/refund')) return responder({ id: 'REF', status: 'COMPLETED' }, 201);
    const orden = ordenes.get(pathname.split('/')[4]);
    if (method === 'GET') return responder(orden);

    const modo = fallo;
    fallo = null;
    if (modo === 'corte') {
      cobrar(orden);
      throw new TypeError('fetch failed');
    }
    if (modo === 'corte sin cobrar') throw new TypeError('fetch failed');
    if (modo === 'pendiente') return responder(cobrar(orden, 'PENDING'), 201);
    if (modo === 'otro monto') {
      orden.purchase_units[0].amount = { currency_code: 'USD', value: '0.01' };
      return responder(cobrar(orden), 201);
    }
    if (modo) return errorDe(modo);
    if (orden.status === 'COMPLETED') return errorDe('ORDER_ALREADY_CAPTURED');
    return responder(cobrar(orden), 201);
  };

  beforeAll(async () => {
    e = await crearEntorno({ PAYPAL_OFICIAL: 'true', PAYPAL_CLIENT_ID: 'cliente-de-prueba', PAYPAL_CLIENT_SECRET: 'secreto-de-prueba' });
  });
  beforeEach(async () => {
    ordenes = new Map();
    llamadas = [];
    fallo = null;
    jest.spyOn(global, 'fetch').mockImplementation(paypalSimulado);
    jest.spyOn(console, 'error').mockImplementation(() => {});
    await e.query('TRUNCATE ordenes, pagos, reservas, asientos, puntos_usuario, transacciones_puntos CASCADE');
    await e.query('UPDATE funciones_cine SET precio = 5 WHERE id = $1', [e.ids.funcion]);
    asientoId = (
      await e.query("INSERT INTO asientos (funcion_id, fila, numero, precio) VALUES ($1, 'A', 1, 5) RETURNING id", [e.ids.funcion])
    ).rows[0].id;
  });
  afterEach(() => jest.restoreAllMocks());
  afterAll(() => e.cerrar());

  const abrir = async (cambios = {}) => {
    const reserva = await e.pedir('post', '/holds', 'cliente', { funcionId: e.ids.funcion, asientos: [{ asientoId }] });
    const compra = {
      clave: randomUUID(),
      metodo: 'paypal',
      reservaId: reserva.body.data.id,
      cliente: { nombre: 'Ana Prueba', email: 'ana@cine.test' },
      ...cambios
    };
    const res = await e.pedir('post', '/checkout/payments', 'cliente', compra);
    return { compra, res, clave: compra.clave };
  };
  const capturar = (clave, usuario = 'cliente') => e.pedir('post', `/checkout/payments/${clave}/capture`, usuario);
  const consultar = async (clave) => (await e.pedir('get', `/checkout/payments/${clave}`, 'cliente')).body.data;
  const pedidos = async () => (await e.query('SELECT total, metodo_pago, paypal_transaction_id, paypal_payer_id FROM ordenes')).rows;
  const envejecer = () => e.query("UPDATE pagos SET fecha_actualizacion = now() - interval '2 minutes'");
  const cobros = () => [...ordenes.values()].reduce((total, orden) => total + orden.cobros, 0);
  const capturas = () => llamadas.filter((llamada) => llamada.pathname.endsWith('/capture'));
  const reembolsos = () => llamadas.filter((llamada) => llamada.pathname.endsWith('/refund'));

  test('el servidor calcula el monto, cobra una vez y guarda la compra', async () => {
    const { res, clave } = await abrir({ total: 0.01, amount: '0.01' });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ estado: 'esperando', paypalOrdenId: 'ORDEN1', total: 5.67 });
    expect(llamadas[0].datos.purchase_units[0].amount).toEqual({ currency_code: 'USD', value: '5.67' });
    expect(await pedidos()).toEqual([]);

    const cobro = await capturar(clave);
    expect(cobro.status).toBe(200);
    expect(cobro.body.data.estado).toBe('aprobado');
    expect(await pedidos()).toEqual([
      { total: 5.67, metodo_pago: 'PayPal', paypal_transaction_id: 'CAP-ORDEN1', paypal_payer_id: 'COMPRADOR' }
    ]);
  });

  test('capturar varias veces, seguidas o a la vez, cobra una sola', async () => {
    const { clave } = await abrir();
    await Promise.all([capturar(clave), capturar(clave), capturar(clave)]);
    await capturar(clave);
    expect(cobros()).toBe(1);
    expect(await pedidos()).toHaveLength(1);
  });

  test('repetir el inicio del pago devuelve la misma orden de PayPal', async () => {
    const { compra } = await abrir();
    const otra = await e.pedir('post', '/checkout/payments', 'cliente', compra);
    expect(otra.body.data.paypalOrdenId).toBe('ORDEN1');
    expect(ordenes.size).toBe(1);
  });

  test.each([
    ['vencida', () => e.query("UPDATE reservas SET vence = now() - interval '1 second'"), 'HOLD_EXPIRED'],
    ['soltada', () => e.pedir('get', '/holds/current', 'cliente').then((r) => e.pedir('delete', `/holds/${r.body.data.id}`, 'cliente')), 'HOLD_EXPIRED'],
    ['con otro precio', () => e.pedir('put', `/functions/${e.ids.funcion}`, 'admin', { precio: 9 }), 'PURCHASE_CHANGED'],
    ['de una función que ya empezó', () => e.query('UPDATE funciones_cine SET fecha = CURRENT_DATE - 1'), 'SHOWTIME_STARTED']
  ])('una reserva %s no se cobra aunque la persona ya haya aprobado', async (_, cambiar, code) => {
    const { clave } = await abrir();
    await cambiar();
    const res = await capturar(clave);
    await e.query('UPDATE funciones_cine SET fecha = CURRENT_DATE + 3');
    expect(res.status).toBe(409);
    expect(res.body.code).toBe(code);
    expect(capturas()).toEqual([]);
    expect((await consultar(clave)).estado).toBe('cancelado');
  });

  test('si se corta después de cobrar, la compra se completa al consultar', async () => {
    const { clave } = await abrir();
    fallo = 'corte';
    const res = await capturar(clave);
    expect(res.status).toBe(202);
    expect(res.body.data.estado).toBe('en_proceso');
    // Mientras tanto la reserva no vence
    await e.query("UPDATE reservas SET vence = now() - interval '1 minute'");
    expect((await e.query('SELECT estado FROM reservas')).rows[0].estado).toBe('en_pago');

    await envejecer();
    expect((await consultar(clave)).estado).toBe('aprobado');
    expect(cobros()).toBe(1);
    expect(await pedidos()).toHaveLength(1);
  });

  test('si se corta antes de cobrar, no hay cobro y la reserva vuelve', async () => {
    const { clave } = await abrir();
    fallo = 'corte sin cobrar';
    expect((await capturar(clave)).status).toBe(202);
    await envejecer();
    expect((await consultar(clave)).estado).toBe('sin_respuesta');
    expect(cobros()).toBe(0);
    expect((await e.query('SELECT estado FROM reservas')).rows[0].estado).toBe('activa');
  });

  test('un cobro que PayPal revisa queda en proceso hasta que lo confirma', async () => {
    const { clave } = await abrir();
    fallo = 'pendiente';
    expect((await capturar(clave)).status).toBe(202);
    await envejecer();
    expect((await consultar(clave)).estado).toBe('en_proceso');
    ordenes.get('ORDEN1').purchase_units[0].payments.captures[0].status = 'COMPLETED';
    expect((await consultar(clave)).estado).toBe('aprobado');
  });

  test.each([['INSTRUMENT_DECLINED'], ['ORDER_NOT_APPROVED']])('%s: no hay compra y se puede intentar de nuevo', async (issue) => {
    await e.query('INSERT INTO puntos_usuario (usuario_id, puntos_actuales) VALUES ($1, 100)', [e.usuarios.cliente.id]);
    const { clave, compra } = await abrir({ puntos: 100 });
    fallo = issue;
    const res = await capturar(clave);
    expect(res.status).toBe(402);
    expect(await pedidos()).toEqual([]);
    expect((await e.query('SELECT puntos_actuales AS n FROM puntos_usuario')).rows[0].n).toBe(100);
    const nueva = randomUUID();
    await e.pedir('post', '/checkout/payments', 'cliente', { ...compra, clave: nueva });
    expect((await capturar(nueva)).body.data.estado).toBe('aprobado');
  });

  test('si PayPal cobra otro monto o la compra no se puede guardar, el dinero se devuelve', async () => {
    const primera = await abrir();
    fallo = 'otro monto';
    expect((await capturar(primera.clave)).body.code).toBe('PAYMENT_CANCELLED');
    expect(reembolsos().map((r) => r.datos.amount.value)).toEqual(['0.01']);

    // El asiento se vendió por fuera mientras PayPal cobraba
    const segunda = await abrir();
    const orden = await e.crearOrden('otro');
    await e.query('INSERT INTO entradas (orden_id, funcion_id, asiento_id, precio) VALUES ($1, $2, $3, 5)', [orden, e.ids.funcion, asientoId]);
    expect((await capturar(segunda.clave)).body.code).toBe('PAYMENT_CANCELLED');
    expect(reembolsos()).toHaveLength(2);
    expect(await pedidos()).toHaveLength(1);
  });

  test('cancelar en PayPal no cobra, y ya no se puede capturar', async () => {
    const { clave } = await abrir();
    expect((await e.pedir('post', `/checkout/payments/${clave}/cancel`, 'cliente')).body.data.estado).toBe('cancelado');
    expect((await capturar(clave)).status).toBe(409);
    expect(capturas()).toEqual([]);
  });

  test('nadie captura ni cancela el pago de otro', async () => {
    const { clave } = await abrir();
    expect((await capturar(clave, 'otro')).status).toBe(404);
    expect((await e.pedir('post', `/checkout/payments/${clave}/cancel`, 'otro')).status).toBe(404);
  });

  test('si PayPal no responde al abrir el pago, se avisa y no hay cobro', async () => {
    global.fetch.mockRejectedValue(new TypeError('fetch failed'));
    const { res } = await abrir();
    expect(res.status).toBe(402);
    expect(res.body.error).toContain('PayPal no está disponible');
  });

  test('las opciones dan el Client ID y nunca el secreto', async () => {
    const res = await e.pedir('get', '/checkout/options', 'cliente');
    expect(res.body.data.paypal.clientId).toBe('cliente-de-prueba');
    expect(JSON.stringify(res.body)).not.toContain('secreto');
  });

  test('sin credenciales, PayPal no se ofrece ni se acepta', async () => {
    delete process.env.PAYPAL_CLIENT_SECRET;
    const opciones = await e.pedir('get', '/checkout/options', 'cliente');
    const { res } = await abrir();
    process.env.PAYPAL_CLIENT_SECRET = 'secreto-de-prueba';
    expect(opciones.body.data.paypal.clientId).toBeNull();
    expect(res.body.code).toBe('PAYPAL_NOT_CONFIGURED');
  });

  test('con credenciales pero sin activarlo, el oficial no se ofrece ni se acepta', async () => {
    process.env.PAYPAL_OFICIAL = 'false';
    const opciones = await e.pedir('get', '/checkout/options', 'cliente');
    const { res } = await abrir();
    process.env.PAYPAL_OFICIAL = 'true';
    expect(opciones.body.data.paypal.clientId).toBeNull();
    expect(res.body.code).toBe('PAYPAL_NOT_CONFIGURED');
    expect(llamadas).toEqual([]);
  });
});
