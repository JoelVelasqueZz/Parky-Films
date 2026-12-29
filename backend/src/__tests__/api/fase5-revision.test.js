/** Casos que encontró la revisión del diff de la fase 5 */
const { crearCine } = require('./fase5');

describe('Revisión de la fase 5', () => {
  let c;
  beforeAll(async () => {
    c = await crearCine();
    await c.hacerEmpleado();
  });
  beforeEach(async () => {
    await c.query('DELETE FROM pedidos_bar');
  });
  afterAll(() => c.cerrar());

  const producto = () => [{ productoId: c.ids.producto, cantidad: 1 }];
  const orden = (id) => c.dato('SELECT estado, total::float AS total, reembolso_monto::float AS reembolso, cancelada_por_cine AS "porCine" FROM ordenes WHERE id = $1', [id]);
  const estadoBar = async (id) => (await c.dato('SELECT estado FROM pedidos_bar WHERE orden_id = $1', [id])).estado;
  const reprogramar = async (funcionId) =>
    c.pedir('post', `/functions/${funcionId}/reschedule`, 'admin', { fecha: await c.hoy(12), hora: '17:00', motivo: 'Mantenimiento' });

  test('cancela su compra aunque pagara con puntos y ya gastara los que ganó', async () => {
    const funcionId = await c.crearFuncion();
    await c.darPuntos('cliente', 200);
    const { ordenId } = await c.comprar('cliente', { funcionId, puntos: 200 });
    await c.darPuntos('cliente', 0);
    const { status } = await c.pedir('post', `/orders/${ordenId}/cancel`, 'cliente', {});
    expect(status).toBe(200);
    // Vuelven los 200 usados, menos los ganados que ya había gastado
    expect(await c.saldo('cliente')).toBeLessThan(200);
    expect((await orden(ordenId)).reembolso).toBeCloseTo((await orden(ordenId)).total, 2);
  });

  test('con la función cancelada y el reembolso pendiente, cancelar uno mismo devuelve todo', async () => {
    const funcionId = await c.crearFuncion();
    const { ordenId } = await c.comprar('cliente', { funcionId });
    await c.darPuntos('cliente', 0);
    await c.mover(funcionId, 10); // fuera del plazo normal de cancelación
    await c.query("UPDATE funciones_cine SET estado = 'cancelada' WHERE id = $1", [funcionId]);
    const { status } = await c.pedir('post', `/orders/${ordenId}/cancel`, 'cliente', {});
    expect(status).toBe(200);
    const { total, reembolso, porCine } = await orden(ordenId);
    expect(reembolso).toBeCloseTo(total, 2);
    expect(porCine).toBe(true);
    expect((await c.dato("SELECT COUNT(*)::int AS n FROM avisos_pendientes WHERE orden_id = $1 AND tipo = 'cancelacion'", [ordenId])).n).toBe(1);
  });

  test('no se mueve una función a la que ya entró gente', async () => {
    const funcionId = await c.crearFuncion();
    const { ordenId } = await c.comprar('cliente', { funcionId });
    const { codigoEntrada } = await c.detalle('cliente', ordenId);
    await c.mover(funcionId, 30);
    await c.pedir('post', '/tickets/validate', 'temporal', { codigo: codigoEntrada });
    const { status, body } = await reprogramar(funcionId);
    expect([status, body.code]).toEqual([409, 'TICKETS_USED']);
  });

  test('un pedido recién marcado «listo» no se da por no retirado aunque la función terminó', async () => {
    const funcionId = await c.crearFuncion();
    const { ordenId } = await c.comprar('cliente', { funcionId, productos: producto() });
    await c.mover(funcionId, -600);
    const bar = require('../../modules/bar-orders/bar-orders.repository');
    await c.query("UPDATE pedidos_bar SET estado = 'listo', listo_en = now() WHERE orden_id = $1", [ordenId]);
    await bar.expire();
    expect(await estadoBar(ordenId)).toBe('listo');
    await c.query("UPDATE pedidos_bar SET listo_en = now() - interval '31 minutes' WHERE orden_id = $1", [ordenId]);
    await bar.expire();
    expect(await estadoBar(ordenId)).toBe('no_retirado');
  });

  test('pasada la medianoche, se puede pedir mientras la función de ayer no termine', async () => {
    const funcionId = await c.crearFuncion();
    const { ordenId } = await c.comprar('cliente', { funcionId, productos: producto() });
    // El pedido es de ayer y su función todavía no termina
    await c.mover(funcionId, -10);
    await c.query('UPDATE pedidos_bar SET dia = CURRENT_DATE - 1 WHERE orden_id = $1', [ordenId]);
    const { codigo } = (await c.pedir('get', '/bar-orders/screen', 'temporal')).body.data;
    const { status } = await c.pedir('post', '/bar-orders/request', 'cliente', { codigo });
    expect(status).toBe(200);
    expect(await estadoBar(ordenId)).toBe('preparando');
  });

  test('alargar una película no puede dejar funciones cruzadas', async () => {
    const pelicula = await c.crearPelicula({ titulo: 'Corta', minutos: 90 });
    const fecha = await c.hoy(20);
    const programar = (peliculaId, hora) =>
      c.pedir('post', '/functions', 'admin', { peliculaId, fecha, hora, sala: 'Sala 3', precio: 5 });
    expect((await programar(pelicula, '10:00')).status).toBe(201);
    expect((await programar(await c.crearPelicula({ titulo: 'Siguiente' }), '12:00')).status).toBe(201);
    const ficha = (await c.pedir('get', `/movies/${pelicula}`)).body.data;
    const cambiar = (duracionMinutos) =>
      c.pedir('put', `/movies/${pelicula}`, 'admin', { ...ficha, fechaEstreno: ficha.fechaEstreno, duracionMinutos });

    const larga = await cambiar(101); // 10:00 + 101 + 20 de limpieza pasa de las 12:00
    expect([larga.status, larga.body.code]).toEqual([409, 'ROOM_BUSY']);
    expect((await c.dato('SELECT duracion_minutos AS n FROM peliculas WHERE id = $1', [pelicula])).n).toBe(90);
    expect((await cambiar(100)).status).toBe(200);
  });

  test('el regalo de cumpleaños exige que la fecha lleve 30 días guardada', async () => {
    const funcionId = await c.crearFuncion();
    await c.comprar('cliente', { funcionId });
    await c.mover(funcionId, -600);
    const { d } = await c.dato("SELECT (CURRENT_DATE - INTERVAL '20 years')::date::text AS d");
    const antes = await c.saldo('cliente');
    await c.pedir('put', '/account', 'cliente', { fechaNacimiento: d });
    const nivel = () => c.pedir('get', '/account/level', 'cliente');
    await nivel();
    expect(await c.saldo('cliente')).toBe(antes);
    const envejecer = (dias) =>
      c.query('UPDATE usuarios SET fecha_nacimiento_desde = now() - make_interval(days => $2) WHERE id = $1', [c.usuarios.cliente.id, dias]);
    await envejecer(29);
    await c.pedir('put', '/account', 'cliente', { fechaNacimiento: d }); // guardar lo mismo no reinicia la cuenta
    await nivel();
    expect(await c.saldo('cliente')).toBe(antes);
    await envejecer(30);
    await nivel();
    expect(await c.saldo('cliente')).toBe(antes + 100);
  });

  test('eliminar la cuenta borra los dígitos de la tarjeta y la auditoría no copia el código de entrada', async () => {
    const { body } = await c.pedir('post', '/account/cards', 'otro', { marca: 'Visa', ultimos4: '7391', mes: 12, anio: 2030 });
    const funcionId = await c.crearFuncion();
    const { ordenId } = await c.comprar('otro', { funcionId, tarjeta: undefined, tarjetaId: body.data.id });
    await c.mover(funcionId, -600);
    expect((await c.pedir('post', '/account/delete', 'otro', { password: c.CLAVE })).status).toBe(200);
    const rastro = await c.dato(
      `SELECT (SELECT metodo_pago FROM ordenes WHERE id = $1) AS metodo,
              (SELECT string_agg(compra::text, ' ') FROM pagos WHERE orden_id = $1) AS compra,
              (SELECT COUNT(*)::int FROM auditoria_sistema WHERE datos_nuevos ? 'codigo_entrada' OR datos_anteriores ? 'codigo_entrada') AS codigos`,
      [ordenId]
    );
    expect(rastro.metodo).not.toContain('7391');
    expect(rastro.compra).not.toContain('7391');
    expect(rastro.codigos).toBe(0);
  });
});
