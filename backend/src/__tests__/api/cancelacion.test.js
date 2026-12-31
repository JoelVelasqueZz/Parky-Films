/** Cancelar una compra: hasta cuándo, qué se devuelve y qué queda libre */
const { randomUUID } = require('crypto');
const { crearEntorno } = require('./entorno');
const paypal = require('../../modules/checkout/paypal.client');

describe('Cancelación', () => {
  let e;
  let asientos;
  beforeAll(async () => {
    e = await crearEntorno({ PAYPAL_OFICIAL: 'true', PAYPAL_CLIENT_ID: 'cliente-de-prueba', PAYPAL_CLIENT_SECRET: 'secreto-de-prueba' });
  });
  beforeEach(async () => {
    await e.query('TRUNCATE ordenes, pagos, reservas, asientos, puntos_usuario, transacciones_puntos CASCADE');
    await e.query('UPDATE funciones_cine SET fecha = CURRENT_DATE + 3 WHERE id = $1', [e.ids.funcion]);
    const { rows } = await e.query(
      "INSERT INTO asientos (funcion_id, fila, numero, precio) SELECT $1, 'A', n, 5 FROM generate_series(1, 3) n RETURNING id",
      [e.ids.funcion]
    );
    asientos = rows.map((fila) => fila.id);
  });
  afterEach(() => jest.restoreAllMocks());
  afterAll(() => e.cerrar());

  const comprar = async (cambios = {}, usuario = 'cliente') => {
    const reserva = await e.pedir('post', '/holds', usuario, {
      funcionId: e.ids.funcion,
      asientos: asientos.slice(0, 2).map((asientoId) => ({ asientoId }))
    });
    const res = await e.pedir('post', '/checkout/payments', usuario, {
      clave: randomUUID(),
      metodo: 'tarjeta',
      tarjeta: 'aprobada',
      reservaId: reserva.body.data.id,
      cliente: { nombre: 'Ana Prueba', email: 'ana@cine.test' },
      ...cambios
    });
    expect(res.status).toBe(201);
    return res.body.data;
  };
  /** La función empieza dentro de esos minutos, según el reloj de la base */
  const empiezaEn = (minutos) =>
    e.query(
      `UPDATE funciones_cine SET fecha = (LOCALTIMESTAMP + make_interval(mins => $1))::date,
              hora = (LOCALTIMESTAMP + make_interval(mins => $1))::time WHERE id = $2`,
      [minutos, e.ids.funcion]
    );
  const ver = (orden, usuario = 'cliente') => e.pedir('get', `/orders/${orden}/cancellation`, usuario);
  const cancelar = (orden, usuario = 'cliente', cuerpo = {}) => e.pedir('post', `/orders/${orden}/cancel`, usuario, cuerpo);
  const saldo = async () => (await e.query('SELECT puntos_actuales AS n FROM puntos_usuario WHERE usuario_id = $1', [e.usuarios.cliente.id])).rows[0].n;
  const darPuntos = (n) => e.query('INSERT INTO puntos_usuario (usuario_id, puntos_actuales) VALUES ($1, $2)', [e.usuarios.cliente.id, n]);

  test('se permite a 61 minutos y se rechaza a 59', async () => {
    const { ordenId } = await comprar();
    await empiezaEn(59);
    expect((await ver(ordenId)).body.data).toMatchObject({ permitida: false, minutosAntes: 60 });
    const tarde = await cancelar(ordenId);
    expect([tarde.status, tarde.body.code]).toEqual([409, 'TOO_LATE']);
    await empiezaEn(61);
    expect((await ver(ordenId)).body.data.permitida).toBe(true);
    expect((await cancelar(ordenId)).status).toBe(200);
  });

  test('«Tus entradas» lista solo las propias, sin las canceladas ni las terminadas', async () => {
    const proximas = async (usuario = 'cliente') => (await e.pedir('get', '/orders/tickets', usuario)).body.data;
    const { ordenId } = await comprar();
    await empiezaEn(90);
    const [entrada, ...resto] = await proximas();
    expect(resto).toEqual([]);
    expect(entrada).toMatchObject({ ordenId, sala: 'Sala 1', asientos: ['A1', 'A2'], codigoEntrada: expect.any(String) });
    expect(entrada.codigoQr).toMatch(/^data:image\/png/);
    // Lo que la app guarda para avisar y mostrar la entrada sin conexión
    expect(entrada).toMatchObject({ peliculaPoster: null, formato: '2D', idioma: 'doblada' });
    expect(Math.abs(new Date(entrada.empiezaEn) - Date.now() - 90 * 60 * 1000)).toBeLessThanOrEqual(61 * 1000);
    // empiezaEn redondea al minuto
    expect(Math.abs(entrada.segundosParaEmpezar - 90 * 60)).toBeLessThanOrEqual(61);
    expect(await proximas('otro')).toEqual([]);

    await empiezaEn(-179);
    expect(await proximas()).toHaveLength(1);
    await empiezaEn(-181);
    expect(await proximas()).toEqual([]);
    await empiezaEn(90);
    await cancelar(ordenId);
    expect(await proximas()).toEqual([]);
  });

  test('la entrada pierde su código QR', async () => {
    const { ordenId } = await comprar();
    const codigo = async () => {
      const { codigoEntrada, codigoQr } = (await e.pedir('get', `/orders/${ordenId}`, 'cliente')).body.data;
      return [codigoEntrada, codigoQr];
    };
    expect(await codigo()).toEqual([expect.any(String), expect.stringMatching(/^data:image\/png/)]);
    await cancelar(ordenId);
    expect(await codigo()).toEqual([null, null]);
  });

  test('libera los asientos y otra persona los puede comprar', async () => {
    const { ordenId } = await comprar();
    await cancelar(ordenId);
    const { rows } = await e.query('SELECT COUNT(*)::int AS n FROM asientos WHERE esta_ocupado');
    expect(rows[0].n).toBe(0);
    await comprar({}, 'otro');
  });

  test('devuelve los puntos usados y quita los ganados', async () => {
    await darPuntos(300);
    // 10 × 1.05 × 1.08 = 11.34 - 3.00
    const { ordenId, total } = await comprar({ puntos: 300 });
    expect([total, await saldo()]).toEqual([8.34, 8]);
    const { data } = (await cancelar(ordenId)).body;
    expect(data).toMatchObject({ reembolso: 8.34, puntosDevueltos: 300, puntosRetirados: 8, puntosFaltantes: 0, reembolsoEstado: 'completado' });
    expect(await saldo()).toBe(300);
  });

  test('si ya gastó los puntos ganados, lo que falta sale del reembolso', async () => {
    const { ordenId } = await comprar();
    await e.query('UPDATE puntos_usuario SET puntos_actuales = 4');
    // Ganó 11 y le quedan 4: faltan 7 puntos, que son $0.07
    expect((await ver(ordenId)).body.data).toMatchObject({ pagado: 11.34, reembolso: 11.27, puntosFaltantes: 7, valorFaltantes: 0.07 });
    expect((await cancelar(ordenId)).body.data.reembolso).toBe(11.27);
    expect(await saldo()).toBe(0);
  });

  test('si el reembolso ya no es el que se mostró, avisa antes de cancelar', async () => {
    const { ordenId } = await comprar();
    const { reembolso } = (await ver(ordenId)).body.data;
    await e.query('UPDATE puntos_usuario SET puntos_actuales = 0');
    expect((await cancelar(ordenId, 'cliente', { reembolsoEsperado: reembolso })).body.code).toBe('REFUND_CHANGED');
    expect((await e.query('SELECT estado FROM ordenes')).rows[0].estado).toBe('completada');
  });

  test('cancelar varias veces a la vez devuelve una sola', async () => {
    await darPuntos(100);
    const { ordenId } = await comprar({ puntos: 100 });
    const respuestas = await Promise.all([cancelar(ordenId), cancelar(ordenId), cancelar(ordenId)]);
    expect(respuestas.map((r) => r.status).sort()).toEqual([200, 409, 409]);
    expect(await saldo()).toBe(100);
  });

  test('una compra solo del bar se cancela mientras nadie la prepare', async () => {
    const soloBar = () => comprar({ reservaId: null, productos: [{ productoId: e.ids.producto, cantidad: 1 }] });
    expect((await cancelar((await soloBar()).ordenId)).status).toBe(200);
    const { ordenId } = await soloBar();
    await e.query("UPDATE pedidos_bar SET estado = 'preparando' WHERE orden_id = $1", [ordenId]);
    expect((await cancelar(ordenId)).body.code).toBe('BAR_IN_PROGRESS');
  });

  test('nadie cancela ni consulta la compra de otro; el administrador sí', async () => {
    const { ordenId } = await comprar();
    expect((await ver(ordenId, 'otro')).status).toBe(404);
    expect((await cancelar(ordenId, 'otro')).status).toBe(404);
    expect((await cancelar(ordenId, 'admin')).status).toBe(200);
  });

  test('lista e informes: cantidades sin inflar y sin contar lo cancelado', async () => {
    const productos = [
      { productoId: e.ids.producto, cantidad: 2 },
      { productoId: e.ids.producto, cantidad: 1, notas: 'Sin queso' }
    ];
    const { ordenId, total } = await comprar({ productos });
    const [pedido] = (await e.pedir('get', '/orders', 'cliente')).body.data;
    expect(pedido).toMatchObject({ totalEntradas: 2, totalProductosBar: 3, cancelable: true });

    const informe = async () => (await e.pedir('get', '/reports/combinado', 'admin')).body.data.resumenCombinado;
    const antes = await informe();
    expect(antes).toMatchObject({ ingresosTotales: total, totalIngresosPeliculas: 10, totalIngresosBar: 12, entradasVendidas: 2, productosVendidos: 3 });
    const suma = antes.totalIngresosPeliculas + antes.totalIngresosBar + antes.cargosEImpuestos - antes.descuentoPuntos;
    expect(suma).toBeCloseTo(antes.ingresosTotales, 2);
    await cancelar(ordenId);
    expect(await informe()).toMatchObject({ ingresosTotales: 0, entradasVendidas: 0, productosVendidos: 0 });
  });

  describe('pagada con PayPal', () => {
    beforeEach(() => {
      jest.spyOn(console, 'error').mockImplementation(() => {});
      jest.spyOn(paypal, 'createOrder').mockResolvedValue('ORDEN');
      jest.spyOn(paypal, 'captureOrder').mockImplementation(async () => ({
        orderStatus: 'COMPLETED',
        capture: { id: 'CAP', status: 'COMPLETED', amount: 11.34, currency: 'USD', payerId: 'COMPRADOR' }
      }));
    });
    const comprarConPayPal = async () => {
      const { clave } = await comprar({ metodo: 'paypal' });
      return (await e.pedir('post', `/checkout/payments/${clave}/capture`, 'cliente')).body.data.ordenId;
    };
    const estadoReembolso = async () => (await e.query('SELECT reembolso_estado AS r FROM ordenes')).rows[0].r;

    test('devuelve el dinero por PayPal', async () => {
      jest.spyOn(paypal, 'refund').mockResolvedValue({});
      const res = await cancelar(await comprarConPayPal());
      expect(res.body.data.reembolsoEstado).toBe('completado');
      expect(paypal.refund).toHaveBeenCalledTimes(1);
      expect(paypal.refund.mock.calls[0].slice(0, 2)).toEqual(['CAP', 11.34]);
    });

    test('si PayPal falla, la cancelación vale y el reembolso se reintenta con la misma clave', async () => {
      const { retryRefunds } = require('../../modules/orders/cancellation.service');
      jest.spyOn(paypal, 'refund').mockRejectedValueOnce(new Error('sin conexión')).mockResolvedValue({});
      jest.spyOn(paypal, 'getOrder').mockResolvedValue({ refunded: false });
      const res = await cancelar(await comprarConPayPal());
      expect(res.body.data).toMatchObject({ estado: 'cancelada', reembolsoEstado: 'pendiente' });
      await retryRefunds();
      expect(await estadoReembolso()).toBe('pendiente');
      await e.query("UPDATE ordenes SET fecha_cancelacion = now() - interval '2 minutes'");
      await retryRefunds();
      expect(await estadoReembolso()).toBe('completado');
      expect(paypal.refund.mock.calls[0]).toEqual(paypal.refund.mock.calls[1]);
    });

    test('si PayPal ya lo había devuelto, no lo pide otra vez', async () => {
      const { retryRefunds } = require('../../modules/orders/cancellation.service');
      jest.spyOn(paypal, 'refund').mockRejectedValue(new Error('se cortó'));
      jest.spyOn(paypal, 'getOrder').mockResolvedValue({ refunded: true });
      await cancelar(await comprarConPayPal());
      await e.query("UPDATE ordenes SET fecha_cancelacion = now() - interval '2 minutes'");
      await retryRefunds();
      expect(await estadoReembolso()).toBe('completado');
      expect(paypal.refund).toHaveBeenCalledTimes(1);
    });
  });
});
