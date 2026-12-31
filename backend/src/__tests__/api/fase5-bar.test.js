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

  test('el historial y los pedidos traen las imágenes de lo comprado', async () => {
    await c.query("UPDATE productos_bar SET imagen = 'assets/combo.png' WHERE id = $1", [c.ids.producto]);
    await comprarBar();
    expect((await mios())[0].imagenes).toEqual(['assets/combo.png']);
    const { data } = (await c.pedir('get', '/orders?tipo=bar', 'cliente')).body;
    expect(data[0].imagenes).toEqual(['assets/combo.png']);
  });

  describe('el personal lee el QR de la compra', () => {
    const leer = (codigo, usuario = 'temporal') => c.pedir('post', '/bar-orders/scan', usuario, { codigo });
    const conFuncion = async (dias, productos = [{ productoId: c.ids.producto, cantidad: 2 }]) => {
      const funcionId = await c.crearFuncion({ minutos: dias * 24 * 60 + 30 });
      return c.comprar('cliente', { funcionId, productos });
    };
    const qrDe = async (ordenId) => (await mios()).find((pedido) => pedido.ordenId === ordenId).qr;

    test('con el QR de la entrada se preparan sus snacks, y la entrada sigue sin usar', async () => {
      const { ordenId } = await conFuncion(0);
      const porRetirar = async () => (await c.pedir('get', '/orders/tickets', 'cliente')).body.data.find((t) => t.ordenId === ordenId).snacksPorRetirar;
      const qr = await qrDe(ordenId);
      expect(qr).toMatch(/^PF-T1:/);
      expect(await porRetirar()).toBe(true);
      const { status, body } = await leer(qr);
      expect([status, body.data.resultado]).toEqual([200, 'iniciado']);
      expect(body.data.pedido).toMatchObject({ ordenId, estado: 'preparando', productos: expect.stringContaining('2 × ') });
      // Leerlo otra vez dice en qué va, sin empezar de nuevo
      expect((await leer(qr)).body.data.resultado).toBe('preparando');
      await avanzar(ordenId, 'listo');
      expect((await leer(qr)).body.data.resultado).toBe('listo');
      await avanzar(ordenId, 'entregado');
      const final = (await leer(qr)).body.data;
      expect(final.resultado).toBe('entregado');
      expect(final.pedido.entregadoEn).toBeTruthy();
      expect(await porRetirar()).toBe(false);
      // En la puerta sigue valiendo, y una vez entregado el pedido ya no ofrece QR
      expect((await c.pedir('post', '/tickets/validate', 'temporal', { codigo: qr })).body.data.resultado).toBe('valida');
      expect(await qrDe(ordenId)).toBeNull();
    });

    test('una compra solo de snacks tiene su propio QR, que en la puerta no sirve', async () => {
      const { ordenId } = await comprarBar();
      const qr = await qrDe(ordenId);
      expect(qr).toMatch(/^PF-S1:[2-9A-Z]{10}$/);
      expect((await c.pedir('post', '/tickets/validate', 'temporal', { codigo: qr })).body.data).toEqual({ resultado: 'falsa', soloBar: true });
      const detalle = (await c.pedir('get', `/orders/${ordenId}`, 'cliente')).body.data;
      expect([detalle.codigoEntrada, detalle.codigoQr]).toEqual([null, null]);
      expect(detalle.pedidoBar).toMatchObject({ qr, codigoQr: expect.stringMatching(/^data:image/) });
      // Escrito a mano, sin la marca y en minúsculas
      expect((await leer(qr.slice(6).toLowerCase())).body.data.resultado).toBe('iniciado');
    });

    test('una entrada sin snacks, otro día, una cancelada y un código inventado se distinguen', async () => {
      const sola = await conFuncion(0, []);
      const entrada = (await c.pedir('get', `/orders/${sola.ordenId}`, 'cliente')).body.data.codigoEntrada;
      expect((await leer(`PF-T1:${entrada}`)).body.data).toEqual({ resultado: 'sin_snacks' });

      const luego = await comprarBar('cliente', { retiro: await c.hoy(2) });
      const qr = await qrDe(luego.ordenId);
      expect((await leer(qr)).body.data).toMatchObject({ resultado: 'otro_dia', pedido: { dia: await c.hoy(2), estado: 'pagado' } });
      expect((await c.pedir('post', `/orders/${luego.ordenId}/cancel`, 'cliente', {})).status).toBe(200);
      expect((await leer(qr)).body.data.resultado).toBe('cancelada');

      expect((await leer('PF-S1:ZZZZZZZZZZ')).body.data).toEqual({ resultado: 'falsa' });
      expect((await leer('http://localhost:4200/retiro?codigo=K7M2QX')).body.data).toEqual({ resultado: 'falsa' });
      expect((await leer('')).status).toBe(400);
    });

    test('cuatro lecturas a la vez lo empiezan una vez, y un cliente no puede leer', async () => {
      const { ordenId } = await comprarBar();
      const qr = await qrDe(ordenId);
      expect((await leer(qr, 'cliente')).status).toBe(403);
      const resultados = (await Promise.all([leer(qr), leer(qr), leer(qr), leer(qr)])).map((r) => r.body.data.resultado);
      expect(resultados.sort()).toEqual(['iniciado', 'preparando', 'preparando', 'preparando']);
    });

    test('las compras de antes también reciben su código', async () => {
      const { ordenId } = await comprarBar();
      await c.query('UPDATE ordenes SET codigo_entrada = NULL WHERE id = $1', [ordenId]);
      expect(await qrDe(ordenId)).toBeNull();
      await require('../../../db/completar-codigos').completarCodigos({ query: c.query });
      expect(await qrDe(ordenId)).toMatch(/^PF-S1:/);
    });
  });
});
