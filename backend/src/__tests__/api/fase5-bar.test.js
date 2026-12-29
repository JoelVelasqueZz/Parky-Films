/** Aceptación: retirar en el bar y existencias */
const { crearCine } = require('./fase5');

describe('Bar', () => {
  let c;
  beforeAll(async () => {
    c = await crearCine();
    await c.hacerEmpleado();
  });
  beforeEach(async () => {
    await c.query('DELETE FROM pedidos_bar');
    await c.query('UPDATE productos_bar SET existencias = NULL');
  });
  afterAll(() => c.cerrar());

  const comprarBar = (usuario = 'cliente', extra = {}) =>
    c.comprar(usuario, { productos: [{ productoId: c.ids.producto, cantidad: 1 }], ...extra });
  const pantalla = async () => (await c.pedir('get', '/bar-orders/screen', 'temporal')).body.data;
  const pedir = (usuario, cuerpo) => c.pedir('post', '/bar-orders/request', usuario, cuerpo);
  const mios = async (usuario = 'cliente') => (await c.pedir('get', '/bar-orders/mine', usuario)).body.data;
  const avanzar = (ordenId, estado, usuario = 'temporal') => c.pedir('patch', `/bar-orders/${ordenId}`, usuario, { estado });

  test('pagado → preparando (con el QR de la pantalla) → listo → entregado, una sola vez', async () => {
    const { ordenId } = await comprarBar();
    expect(await mios()).toMatchObject([{ ordenId, estado: 'pagado' }]);
    const { codigo, url } = await pantalla();
    expect(url).toContain('/retiro');
    const respuesta = await pedir('cliente', { codigo });
    expect(respuesta.status).toBe(200);
    expect((await mios())[0].estado).toBe('preparando');
    expect((await avanzar(ordenId, 'entregado')).status).toBe(409); // no se salta «listo»
    expect((await avanzar(ordenId, 'listo')).status).toBe(200);
    expect((await avanzar(ordenId, 'entregado')).status).toBe(200);
    expect((await avanzar(ordenId, 'entregado')).status).toBe(409);
  });

  test('dos entregas a la vez: cuenta una', async () => {
    const { ordenId } = await comprarBar();
    await pedir('cliente', { codigo: (await pantalla()).codigo });
    await avanzar(ordenId, 'listo');
    const respuestas = await Promise.all([avanzar(ordenId, 'entregado'), avanzar(ordenId, 'entregado'), avanzar(ordenId, 'entregado')]);
    expect(respuestas.filter((r) => r.status === 200)).toHaveLength(1);
  });

  test('un código de la pantalla de hace más de un minuto ya no sirve', async () => {
    await comprarBar();
    const { codigo } = await pantalla();
    jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'setTimeout', 'setInterval', 'queueMicrotask'], now: Date.now() + 61000 });
    try {
      const { status, body } = await pedir('cliente', { codigo });
      expect([status, body.code]).toEqual([400, 'QR_EXPIRED']);
    } finally {
      jest.useRealTimers();
    }
    expect((await pedir('cliente', { codigo: 'ABCDEF' })).body.code).toBe('QR_EXPIRED');
  });

  test('solo se prepara el día elegido y solo lo propio', async () => {
    const { ordenId } = await comprarBar('cliente', { retiro: await c.hoy(2) });
    const { codigo } = await pantalla();
    expect((await pedir('cliente', { codigo })).body.code).toBe('NOTHING_TO_PREPARE');
    expect((await pedir('otro', { codigo, ordenId })).body.code).toBe('NOTHING_TO_PREPARE');
    expect((await mios('otro'))).toEqual([]);
    expect((await comprarBar('cliente', { retiro: await c.hoy(8) })).status).toBe(400);
    expect((await comprarBar('cliente', { retiro: await c.hoy(-1) })).status).toBe(400);
  });

  test('con la función, el retiro es el día de la función', async () => {
    const funcionId = await c.crearFuncion();
    await c.comprar('cliente', { funcionId, productos: [{ productoId: c.ids.producto, cantidad: 1 }], retiro: await c.hoy() });
    expect((await mios())[0].dia).toBe(await c.hoy(3));
  });

  test('un pedido solo de bar se cancela en «pagado» y ya no en «preparando»', async () => {
    const primero = await comprarBar();
    const cancelar = (id) => c.pedir('post', `/orders/${id}/cancel`, 'cliente', {});
    expect((await cancelar(primero.ordenId)).status).toBe(200);
    const segundo = await comprarBar();
    await pedir('cliente', { codigo: (await pantalla()).codigo });
    const { status, body } = await cancelar(segundo.ordenId);
    expect([status, body.code]).toEqual([409, 'BAR_IN_PROGRESS']);
  });

  test('lo que nadie retira pasa a «no retirado», sin reembolso', async () => {
    const { ordenId } = await comprarBar();
    await c.query('UPDATE pedidos_bar SET dia = CURRENT_DATE - 1 WHERE orden_id = $1', [ordenId]);
    await require('../../modules/bar-orders/bar-orders.service').expire();
    expect((await mios())[0].estado).toBe('no_retirado');
    expect((await c.pedir('post', `/orders/${ordenId}/cancel`, 'cliente', {})).status).toBe(409);
  });

  test('las existencias no se venden dos veces y vuelven al cancelar', async () => {
    await c.query('UPDATE productos_bar SET existencias = 1 WHERE id = $1', [c.ids.producto]);
    const [una, otra] = await Promise.all([comprarBar('cliente'), comprarBar('otro')]);
    expect([una.status, otra.status].sort()).toEqual([201, 409]);
    const quedan = () => c.dato('SELECT existencias FROM productos_bar WHERE id = $1', [c.ids.producto]);
    expect((await quedan()).existencias).toBe(0);
    const [gano, usuario] = una.status === 201 ? [una, 'cliente'] : [otra, 'otro'];
    await c.pedir('post', `/orders/${gano.ordenId}/cancel`, usuario, {});
    expect((await quedan()).existencias).toBe(1);
  });

  test('un pago rechazado no gasta existencias', async () => {
    await c.query('UPDATE productos_bar SET existencias = 2 WHERE id = $1', [c.ids.producto]);
    await comprarBar('cliente', { tarjeta: 'rechazada' });
    expect((await c.dato('SELECT existencias FROM productos_bar WHERE id = $1', [c.ids.producto])).existencias).toBe(2);
  });

  test('la pantalla y los cambios de estado son solo del personal', async () => {
    const { ordenId } = await comprarBar();
    expect((await c.pedir('get', '/bar-orders/screen', 'cliente')).status).toBe(403);
    expect((await c.pedir('get', '/bar-orders', 'cliente')).status).toBe(403);
    expect((await avanzar(ordenId, 'listo', 'cliente')).status).toBe(403);
    expect((await c.pedir('get', '/bar-orders', 'temporal')).status).toBe(200);
  });
});
