/** Aceptación: cancelar y reprogramar funciones con ventas */
const { crearCine } = require('./fase5');

describe('El cine cambia una función', () => {
  let c;
  beforeAll(async () => {
    c = await crearCine();
    await c.hacerEmpleado();
  });
  afterAll(() => c.cerrar());

  const cancelar = (funcionId) => c.pedir('post', `/functions/${funcionId}/cancel`, 'admin', { motivo: 'Falla del proyector' });
  const reprogramar = async (funcionId, cambios) =>
    c.pedir('post', `/functions/${funcionId}/reschedule`, 'admin', {
      fecha: await c.hoy(12),
      hora: '17:00',
      motivo: 'Mantenimiento de la sala',
      ...cambios
    });
  const orden = (id) =>
    c.dato('SELECT estado, total, reembolso_monto::float AS reembolso, reembolso_estado AS "estadoReembolso" FROM ordenes WHERE id = $1', [id]);
  const contar = async (sql, params) => (await c.dato(`SELECT COUNT(*)::int AS n FROM ${sql}`, params)).n;

  test('devuelve todo lo pagado aunque ya gastara los puntos ganados, y los puntos usados', async () => {
    const funcionId = await c.crearFuncion();
    await c.darPuntos('cliente', 200);
    const { ordenId } = await c.comprar('cliente', { funcionId, lista: ['A1', 'A2'], puntos: 200 });
    const { total } = await orden(ordenId);
    await c.darPuntos('cliente', 0); // gastó los que ganó con esta compra

    const { status, body } = await cancelar(funcionId);
    expect(status).toBe(200);
    expect(body.data).toMatchObject({ compras: 1, reembolsadas: 1 });
    expect(await orden(ordenId)).toMatchObject({ estado: 'cancelada', reembolso: Number(total), estadoReembolso: 'completado' });
    expect(await c.saldo('cliente')).toBe(200);
    expect(await contar('asientos WHERE funcion_id = $1 AND esta_ocupado', [funcionId])).toBe(0);
    expect(await contar("avisos_pendientes WHERE orden_id = $1 AND tipo = 'cancelacion'", [ordenId])).toBe(1);
  });

  test('repetir la cancelación no devuelve dos veces', async () => {
    const funcionId = await c.crearFuncion();
    await c.darPuntos('otro', 100);
    const { ordenId } = await c.comprar('otro', { funcionId, puntos: 100 });
    await c.darPuntos('otro', 0);
    const respuestas = await Promise.all([cancelar(funcionId), cancelar(funcionId), cancelar(funcionId)]);
    expect(respuestas.filter((r) => r.status === 200)).toHaveLength(1);
    expect((await cancelar(funcionId)).body.code).toBe('ALREADY_CANCELLED');
    expect(await c.saldo('otro')).toBe(100);
    expect(await contar("avisos_pendientes WHERE orden_id = $1 AND tipo = 'cancelacion'", [ordenId])).toBe(1);
    expect(await contar("transacciones_puntos WHERE tipo = 'devolucion' AND metadata->>'orden_id' = $1", [ordenId])).toBe(1);
  });

  test('una función cancelada ya no se vende, no se borra y su entrada sale como cancelada', async () => {
    const funcionId = await c.crearFuncion();
    const { ordenId } = await c.comprar('cliente', { funcionId });
    const { codigoEntrada } = await c.detalle('cliente', ordenId);
    await cancelar(funcionId);
    expect((await c.reservar('otro', funcionId, ['A1'])).status).toBe(409);
    expect((await c.pedir('get', '/functions')).body.data.map((f) => f.id)).not.toContain(funcionId);
    expect(await contar('funciones_cine WHERE id = $1', [funcionId])).toBe(1);
    const { body } = await c.pedir('post', '/tickets/validate', 'temporal', { codigo: codigoEntrada });
    expect(body.data.resultado).toBe('cancelada');
  });

  test('si el bar ya entregó los productos, esos no se devuelven', async () => {
    const funcionId = await c.crearFuncion();
    const { ordenId } = await c.comprar('cliente', { funcionId, productos: [{ productoId: c.ids.producto, cantidad: 1 }] });
    const { total } = await orden(ordenId);
    await c.query("UPDATE pedidos_bar SET estado = 'entregado', entregado_en = now() WHERE orden_id = $1", [ordenId]);
    await cancelar(funcionId);
    // Entrada de 5: cargo 5 % e impuesto 8 % = 5.67; el bar (4) se quedó
    expect((await orden(ordenId)).reembolso).toBeCloseTo(5.67, 2);
    expect(Number(total)).toBeCloseTo(10.21, 2);
    expect((await c.dato('SELECT estado FROM pedidos_bar WHERE orden_id = $1', [ordenId])).estado).toBe('entregado');
  });

  test('si no se entregaron, se devuelve todo y el pedido queda cancelado', async () => {
    const funcionId = await c.crearFuncion();
    const { ordenId } = await c.comprar('cliente', { funcionId, productos: [{ productoId: c.ids.producto, cantidad: 1 }] });
    await cancelar(funcionId);
    const { total, reembolso } = await orden(ordenId);
    expect(reembolso).toBe(Number(total));
    expect((await c.dato('SELECT estado FROM pedidos_bar WHERE orden_id = $1', [ordenId])).estado).toBe('cancelado');
  });

  test('reprogramada: avisa, la entrada sigue valiendo y sin respuesta no se pierde', async () => {
    const funcionId = await c.crearFuncion();
    const { ordenId } = await c.comprar('cliente', { funcionId });
    const { codigoEntrada } = await c.detalle('cliente', ordenId);
    const proxima = async () => (await c.pedir('get', '/orders/tickets', 'cliente')).body.data.find((e) => e.ordenId === ordenId);
    expect((await proxima()).cambioPendiente).toBe(false);
    const { status, body } = await reprogramar(funcionId);
    expect([status, body.data.compras]).toEqual([200, 1]);
    expect((await proxima()).cambioPendiente).toBe(true);
    const detalle = await c.detalle('cliente', ordenId);
    expect(detalle.cambio).toMatchObject({ respuesta: null, despues: { hora: '17:00' }, motivo: 'Mantenimiento de la sala' });
    expect(detalle.cambio.antes.hora).not.toBe('17:00');
    expect(detalle.codigoEntrada).toBe(codigoEntrada);
    expect(await contar("avisos_pendientes WHERE orden_id = $1 AND tipo = 'reprogramacion'", [ordenId])).toBe(1);
    await c.mover(funcionId, 30);
    const validada = await c.pedir('post', '/tickets/validate', 'temporal', { codigo: codigoEntrada });
    expect(validada.body.data.resultado).toBe('valida');
  });

  test('puede pedir el reembolso total hasta que empiece, sin perder puntos gastados', async () => {
    const funcionId = await c.crearFuncion();
    const { ordenId } = await c.comprar('cliente', { funcionId });
    const { total } = await orden(ordenId);
    await reprogramar(funcionId, { hora: '12:00' });
    await c.mover(funcionId, 10); // menos de los 60 minutos normales
    await c.darPuntos('cliente', 0);
    expect((await c.pedir('post', `/orders/${ordenId}/change-response`, 'otro', { respuesta: 'reembolso' })).status).toBe(404);
    const { status } = await c.pedir('post', `/orders/${ordenId}/change-response`, 'cliente', { respuesta: 'reembolso' });
    expect(status).toBe(200);
    expect(await orden(ordenId)).toMatchObject({ estado: 'cancelada', reembolso: Number(total) });
    expect((await c.pedir('post', `/orders/${ordenId}/change-response`, 'cliente', { respuesta: 'reembolso' })).status).toBe(409);
  });

  test('aceptar el nuevo horario vuelve a las reglas normales', async () => {
    const funcionId = await c.crearFuncion();
    const { ordenId } = await c.comprar('cliente', { funcionId });
    await reprogramar(funcionId, { hora: '09:00' });
    await c.pedir('post', `/orders/${ordenId}/change-response`, 'cliente', { respuesta: 'aceptar' });
    await c.mover(funcionId, 30);
    const { body } = await c.pedir('post', `/orders/${ordenId}/cancel`, 'cliente', {});
    expect(body.code).toBe('TOO_LATE');
  });

  test('reprogramar tampoco puede cruzar funciones ni ir al pasado', async () => {
    const pelicula = await c.crearPelicula();
    const fecha = await c.hoy(15);
    await c.pedir('post', '/functions', 'admin', { peliculaId: pelicula, fecha, hora: '10:00', sala: 'Sala 4', precio: 5 });
    const funcionId = await c.crearFuncion({ enSala: 'Sala 4' });
    expect((await reprogramar(funcionId, { fecha, hora: '11:00', sala: 'Sala 4' })).body.code).toBe('ROOM_BUSY');
    expect((await reprogramar(funcionId, { fecha: await c.hoy(-1) })).status).toBe(400);
  });

  test('solo un administrador cancela o reprograma', async () => {
    const funcionId = await c.crearFuncion();
    for (const usuario of ['cliente', 'temporal']) {
      expect((await c.pedir('post', `/functions/${funcionId}/cancel`, usuario, { motivo: 'x' })).status).toBe(403);
      expect((await c.pedir('post', `/functions/${funcionId}/reschedule`, usuario, {})).status).toBe(403);
    }
  });
});
