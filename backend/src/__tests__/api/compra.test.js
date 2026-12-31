/** La compra: qué se cobra, cuántas veces y qué queda guardado */
const { randomUUID } = require('crypto');
const { crearEntorno } = require('./entorno');

describe('Compra', () => {
  let e;
  let asientos;
  let palomitas; // con tamaños y extras
  let combo;
  beforeAll(async () => {
    e = await crearEntorno();
    const { id: bar } = (
      await e.query("INSERT INTO productos_bar (nombre, precio, categoria) VALUES ('Palomitas', 4.5, 'Snacks') RETURNING id")
    ).rows[0];
    const uno = async (sql) => (await e.query(sql, [bar])).rows[0].id;
    palomitas = {
      id: bar,
      chico: await uno("INSERT INTO producto_tamanos (producto_id, nombre, precio) VALUES ($1, 'Chico', 3) RETURNING id"),
      grande: await uno("INSERT INTO producto_tamanos (producto_id, nombre, precio) VALUES ($1, 'Grande', 6) RETURNING id"),
      queso: await uno("INSERT INTO producto_extras (producto_id, nombre, precio) VALUES ($1, 'Queso', 1.25) RETURNING id")
    };
    combo = (
      await e.query(
        "INSERT INTO productos_bar (nombre, precio, categoria, es_combo, descuento) VALUES ('Combo', 10, 'Combos', true, 2) RETURNING id"
      )
    ).rows[0].id;
  });
  // Cada prueba empieza con una función sin vender y sin puntos
  beforeEach(async () => {
    // Esta suite compra más veces de las que admite el límite, que se prueba en limites.test.js
    for (const { id } of Object.values(e.usuarios)) require('../../shared/middleware/limits').compra.resetKey(String(id));
    await e.query('TRUNCATE ordenes, pagos, reservas, asientos, puntos_usuario, transacciones_puntos, historial CASCADE');
    await e.query("UPDATE funciones_cine SET fecha = CURRENT_DATE + 3, activo = true WHERE id = $1", [e.ids.funcion]);
    await e.query(
      `INSERT INTO asientos (funcion_id, fila, numero, precio, es_vip)
       SELECT $1, 'A', n, CASE WHEN n > 4 THEN 7.5 ELSE 5 END, n > 4 FROM generate_series(1, 6) n`,
      [e.ids.funcion]
    );
    const { rows } = await e.query('SELECT id, fila || numero AS asiento FROM asientos');
    asientos = Object.fromEntries(rows.map((fila) => [fila.asiento, fila.id]));
  });
  afterAll(() => e.cerrar());

  const reservar = async (usuario, lista) => {
    const elegidos = lista.map((asiento) => {
      const [nombre, tipoEntrada = 'adulto'] = asiento.split(':');
      return { asientoId: asientos[nombre], tipoEntrada };
    });
    return (await e.pedir('post', '/holds', usuario, { funcionId: e.ids.funcion, asientos: elegidos })).body.data?.id;
  };
  const cuerpo = (cambios) => ({
    clave: randomUUID(),
    metodo: 'tarjeta',
    tarjeta: 'aprobada',
    cliente: { nombre: 'Ana Prueba', email: 'ana@cine.test' },
    ...cambios
  });
  const pagar = (usuario, cambios) => e.pedir('post', '/checkout/payments', usuario, cuerpo(cambios));
  const cotizar = (usuario, compra) => e.pedir('post', '/checkout/quote', usuario, compra);
  const darPuntos = (usuario, puntos) =>
    e.query('INSERT INTO puntos_usuario (usuario_id, puntos_actuales, total_ganados) VALUES ($1, $2, $2)', [e.usuarios[usuario].id, puntos]);
  const saldo = async (usuario) => (await e.pedir('get', '/points', usuario)).body.data.puntosActuales;
  const contar = async (tabla) => (await e.query(`SELECT COUNT(*)::int AS n FROM ${tabla}`)).rows[0].n;
  const reserva = async (id) => (await e.query('SELECT estado FROM reservas WHERE id = $1', [id])).rows[0].estado;

  describe('precio', () => {
    test('suma entradas, bar, cargo e impuesto en centavos', async () => {
      const reservaId = await reservar('cliente', ['A1', 'A2:nino', 'A5:tercera_edad']);
      const { status, body } = await cotizar('cliente', {
        reservaId,
        productos: [
          { productoId: palomitas.id, cantidad: 2, tamanoId: palomitas.grande, extrasIds: [palomitas.queso] },
          { productoId: combo, cantidad: 1 }
        ]
      });
      expect(status).toBe(200);
      // 5 + 3.75 + 3.75 + 2 × 7.25 + 8 = 35; cargo 5 % = 1.75; impuesto 8 % de 36.75 = 2.94
      expect(body.data).toMatchObject({ subtotal: 35, cargoServicio: 1.75, impuestos: 2.94, total: 39.69 });
      expect(body.data.productos.map((p) => p.precioUnitario)).toEqual([7.25, 8]);
      expect(body.data.puntos.porGanar).toBe(39);
    });

    test('los montos y porcentajes que mande el cliente no cambian lo que se cobra', async () => {
      const reservaId = await reservar('cliente', ['A1']);
      const res = await pagar('cliente', {
        reservaId,
        productos: [{ productoId: e.ids.producto, cantidad: 1, precio: 0.01, precioUnitario: 0.01, descuento: 99 }],
        precio: 0.01,
        subtotal: 0.01,
        total: 0.01,
        impuestos: 0,
        impuestoPorcentaje: 0,
        descuento: 100,
        entradas: [{ asiento: 'A1', precio: 0 }],
        cartItems: [{ precio: 0.01 }]
      });
      expect(res.status).toBe(201);
      // (5 + 4) × 1.05 × 1.08
      expect(res.body.data.total).toBe(10.21);
      const { rows } = await e.query('SELECT total, subtotal, impuestos, cargo_servicio FROM ordenes');
      expect(rows).toEqual([{ total: 10.21, subtotal: 9, impuestos: 0.76, cargo_servicio: 0.45 }]);
    });

    test('avisa si el precio cambió desde que se vio, y no cobra', async () => {
      const compra = { reservaId: await reservar('cliente', ['A1']) };
      const { total } = (await cotizar('cliente', compra)).body.data;
      await e.pedir('put', `/functions/${e.ids.funcion}`, 'admin', { precio: 9 });
      const res = await pagar('cliente', { ...compra, totalEsperado: total });
      await e.pedir('put', `/functions/${e.ids.funcion}`, 'admin', { precio: 5 });
      expect(res.status).toBe(409);
      expect(res.body.code).toBe('PRICE_CHANGED');
      expect(await contar('ordenes')).toBe(0);
    });

    test.each([
      ['sin elegir tamaño', () => ({ productoId: palomitas.id, cantidad: 1 }), 409],
      ['con un tamaño de otro producto', () => ({ productoId: combo, cantidad: 1, tamanoId: palomitas.chico }), 409],
      ['con un extra que no existe', () => ({ productoId: palomitas.id, cantidad: 1, tamanoId: palomitas.chico, extrasIds: [999] }), 409],
      ['que no existe', () => ({ productoId: 999, cantidad: 1 }), 409],
      ['en cantidad negativa', () => ({ productoId: combo, cantidad: -1 }), 400],
      ['más de diez veces', () => ({ productoId: combo, cantidad: 11 }), 400]
    ])('no vende un producto %s', async (_, producto, estado) => {
      expect((await pagar('cliente', { productos: [producto()] })).status).toBe(estado);
      expect(await contar('ordenes')).toBe(0);
    });
  });

  test('Mis compras dice qué se compró y separa entradas y bar', async () => {
    const reservaId = await reservar('cliente', ['A1', 'A2']);
    await pagar('cliente', { reservaId, productos: [{ productoId: combo, cantidad: 2 }] });
    await pagar('cliente', { productos: [{ productoId: combo, cantidad: 1 }] });
    const listar = async (query = '') => (await e.pedir('get', `/orders${query}`, 'cliente')).body;

    const [bar, mixta] = (await listar()).data;
    expect(bar).toMatchObject({ peliculaTitulo: null, porAsistir: false, productos: '1 × Combo' });
    expect(mixta).toMatchObject({ peliculaTitulo: expect.any(String), porAsistir: true, funcionSala: 'Sala 1', productos: '2 × Combo' });
    expect((await listar('?tipo=entradas')).data.map(({ id }) => id)).toEqual([mixta.id]);
    expect((await listar('?tipo=bar')).data.map(({ id }) => id)).toEqual([bar.id, mixta.id]);
    expect((await listar('?tipo=entradas&limit=1')).pagination).toMatchObject({ total: 1, hasMore: false });
    expect((await e.pedir('get', '/orders?tipo=otro', 'cliente')).status).toBe(400);

    await e.query('UPDATE funciones_cine SET fecha = CURRENT_DATE - 2 WHERE id = $1', [e.ids.funcion]);
    expect((await listar('?tipo=entradas')).data[0].porAsistir).toBe(false);
  });

  describe('PayPal simulado', () => {
    const pagarDemo = (cambios) => pagar('cliente', { metodo: 'paypal_demo', tarjeta: undefined, ...cambios });

    test('se aprueba en un paso, sin salir a internet, con el total del servidor', async () => {
      const fetch = jest.spyOn(global, 'fetch');
      const reservaId = await reservar('cliente', ['A1', 'A2']);
      const { total } = (await cotizar('cliente', { reservaId })).body.data;
      const res = await pagarDemo({ reservaId, total: 0.01, precio: 0.01 });
      expect(res.status).toBe(201);
      expect(res.body.data).toMatchObject({ estado: 'aprobado', metodo: 'paypal_demo', total, paypalOrdenId: null });
      expect(fetch).not.toHaveBeenCalled();
      fetch.mockRestore();

      const pedido = (await e.pedir('get', `/orders/${res.body.data.ordenId}`, 'cliente')).body.data;
      expect(pedido).toMatchObject({ estado: 'completada', total, metodoPago: 'PayPal (simulado)' });
      expect(await reserva(reservaId)).toBe('pagada');
      expect((await e.query('SELECT pagos_paypal::int AS n FROM vista_reporte_ventas')).rows).toEqual([{ n: 1 }]);
    });

    test('repetir la clave a la vez cobra una sola vez, y al cancelar se devuelve todo', async () => {
      const reservaId = await reservar('cliente', ['A1']);
      const clave = randomUUID();
      const respuestas = await Promise.all([1, 2, 3].map(() => pagarDemo({ reservaId, clave })));
      expect(respuestas.filter((res) => res.status === 201)).toHaveLength(1);
      expect(await contar('ordenes')).toBe(1);

      const { ordenId, total } = (await e.pedir('get', `/checkout/payments/${clave}`, 'cliente')).body.data;
      const res = await e.pedir('post', `/orders/${ordenId}/cancel`, 'cliente', {});
      expect(res.body.data).toMatchObject({ estado: 'cancelada', reembolsoEstado: 'completado', reembolso: total });
    });

    test('una reserva vencida no se puede pagar', async () => {
      const reservaId = await reservar('cliente', ['A1']);
      await e.query("UPDATE reservas SET vence = now() - interval '1 second' WHERE id = $1", [reservaId]);
      expect((await pagarDemo({ reservaId })).status).toBe(409);
      expect(await contar('ordenes')).toBe(0);
    });
  });

  describe('pago con tarjeta', () => {
    test('aprobada: guarda el pedido, ocupa los asientos, suma puntos y anota el historial', async () => {
      const reservaId = await reservar('cliente', ['A1', 'A2:nino', 'A3']);
      const res = await pagar('cliente', { reservaId, productos: [{ productoId: combo, cantidad: 1 }] });
      expect(res.status).toBe(201);
      const { ordenId, total, puntosGanados } = res.body.data;

      const pedido = (await e.pedir('get', `/orders/${ordenId}`, 'cliente')).body.data;
      expect(pedido).toMatchObject({ estado: 'completada', total, metodoPago: 'Tarjeta de prueba', emailCliente: 'ana@cine.test' });
      expect(pedido.itemsPeliculas.map((i) => [i.cantidad, i.asientosSeleccionados]).sort()).toEqual([
        [1, ['A2']],
        [2, ['A1', 'A3']]
      ]);
      const { rows } = await e.query('SELECT fila || numero AS asiento FROM asientos WHERE esta_ocupado ORDER BY 1');
      expect(rows.map((r) => r.asiento)).toEqual(['A1', 'A2', 'A3']);
      expect(await contar('entradas WHERE activa')).toBe(3);
      expect(await reserva(reservaId)).toBe('pagada');
      expect(await contar('reserva_asientos')).toBe(0);
      expect(puntosGanados).toBe(Math.floor(total));
      expect(await saldo('cliente')).toBe(puntosGanados);
      expect(await contar("historial WHERE tipo_accion = 'comprada'")).toBe(1);
    });

    test.each([
      ['rechazada', 402, 'PAYMENT_REJECTED'],
      ['sin_respuesta', 504, 'PAYMENT_NO_RESPONSE']
    ])('%s: no cobra, no da puntos y conserva la reserva para reintentar', async (tarjeta, estado, code) => {
      await darPuntos('cliente', 100);
      const reservaId = await reservar('cliente', ['A1']);
      const antes = (await e.pedir('get', '/holds/current', 'cliente')).body.data.vence;
      const clave = randomUUID();
      const res = await pagar('cliente', { clave, reservaId, tarjeta, puntos: 60 });
      expect(res.status).toBe(estado);
      expect(res.body.code).toBe(code);
      expect(await contar('ordenes')).toBe(0);
      expect(await saldo('cliente')).toBe(100);
      expect((await e.pedir('get', '/holds/current', 'cliente')).body.data.vence).toBe(antes);
      expect((await e.pedir('get', `/checkout/payments/${clave}`, 'cliente')).body.data.estado).toBe(
        tarjeta === 'rechazada' ? 'rechazado' : 'sin_respuesta'
      );
      expect((await pagar('cliente', { reservaId })).status).toBe(201);
    });

    test('si alguien envía los datos de una tarjeta, no quedan en ninguna tabla', async () => {
      const reservaId = await reservar('cliente', ['A1']);
      const res = await pagar('cliente', {
        reservaId,
        numero: '4111111111111111',
        cliente: { nombre: 'Ana Prueba', email: 'ana@cine.test', numeroTarjeta: '4111111111111111' }
      });
      expect(res.status).toBe(201);
      const { rows: tablas } = await e.query(
        `SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE'`
      );
      for (const { table_name: tabla } of tablas) {
        expect([tabla, await contar(`"${tabla}" t WHERE t::text LIKE '%4111111111111111%'`)]).toEqual([tabla, 0]);
      }
    });
  });

  describe('una sola vez', () => {
    test('repetir un pago devuelve el mismo resultado y no cobra otra vez', async () => {
      const compra = cuerpo({ reservaId: await reservar('cliente', ['A1']) });
      const enviar = () => e.pedir('post', '/checkout/payments', 'cliente', compra);
      const primera = await enviar();
      const segunda = await enviar();
      expect([primera.status, segunda.status]).toEqual([201, 200]);
      expect(segunda.body.data).toEqual(primera.body.data);
      expect(await contar('ordenes')).toBe(1);
      expect(await saldo('cliente')).toBe(primera.body.data.puntosGanados);
    });

    test('diez envíos a la vez con la misma clave son una sola compra', async () => {
      const compra = cuerpo({ productos: [{ productoId: combo, cantidad: 1 }] });
      await Promise.all(Array.from({ length: 10 }, () => e.pedir('post', '/checkout/payments', 'cliente', compra)));
      expect(await contar('ordenes')).toBe(1);
      expect(await contar('pagos')).toBe(1);
      expect(await contar('transacciones_puntos')).toBe(1);
    });

    test('dos claves para la misma reserva: solo una compra', async () => {
      const reservaId = await reservar('cliente', ['A1', 'A2']);
      const respuestas = await Promise.all([pagar('cliente', { reservaId }), pagar('cliente', { reservaId })]);
      expect(respuestas.map((r) => r.status).sort()).toEqual([201, 409]);
      expect(await contar('ordenes')).toBe(1);
    });

    test('la misma clave con otra compra se rechaza', async () => {
      const compra = cuerpo({ productos: [{ productoId: combo, cantidad: 1 }] });
      expect((await e.pedir('post', '/checkout/payments', 'cliente', compra)).status).toBe(201);
      const otra = { ...compra, productos: [{ productoId: combo, cantidad: 5 }] };
      const res = await e.pedir('post', '/checkout/payments', 'cliente', otra);
      expect(res.body.code).toBe('PAYMENT_KEY_REUSED');
      expect(await contar('ordenes')).toBe(1);
    });

    test('el pago de otra persona no se ve', async () => {
      const compra = cuerpo({ productos: [{ productoId: combo, cantidad: 1 }] });
      await e.pedir('post', '/checkout/payments', 'cliente', compra);
      for (const usuario of ['otro', 'admin']) {
        expect((await e.pedir('get', `/checkout/payments/${compra.clave}`, usuario)).status).toBe(404);
      }
    });
  });

  describe('asientos', () => {
    test('dos personas reservan y pagan el mismo asiento a la vez: solo una compra', async () => {
      for (let vuelta = 0; vuelta < 5; vuelta++) {
        const comprar = async (usuario) => {
          const reservaId = await reservar(usuario, [`A${vuelta + 1}`]);
          return reservaId ? (await pagar(usuario, { reservaId })).status : 'sin reserva';
        };
        const resultados = await Promise.all([comprar('cliente'), comprar('otro')]);
        expect(resultados.filter((r) => r === 201)).toHaveLength(1);
        expect(await contar('ordenes')).toBe(vuelta + 1);
      }
    });

    test('aunque el código fallara, la base no guarda dos entradas activas del mismo asiento', async () => {
      const ordenes = [await e.crearOrden('cliente'), await e.crearOrden('otro')];
      const vender = (orden) =>
        e.query('INSERT INTO entradas (orden_id, funcion_id, asiento_id, precio) VALUES ($1, $2, $3, 5)', [orden, e.ids.funcion, asientos.A1]);
      jest.spyOn(console, 'error').mockImplementation(() => {});
      const resultados = await Promise.allSettled(ordenes.map(vender));
      console.error.mockRestore();
      expect(resultados.map((r) => r.status).sort()).toEqual(['fulfilled', 'rejected']);
      expect(resultados.find((r) => r.status === 'rejected').reason.constraint).toBe('idx_entradas_asiento');
    });

    test('una reserva vencida no se puede pagar y deja los asientos libres', async () => {
      const reservaId = await reservar('cliente', ['A1']);
      await e.query("UPDATE reservas SET vence = now() - interval '1 second'");
      const res = await pagar('cliente', { reservaId });
      expect(res.status).toBe(409);
      expect(res.body.code).toBe('HOLD_EXPIRED');
      expect(await contar('ordenes')).toBe(0);
      const nueva = await reservar('otro', ['A1']);
      expect((await pagar('otro', { reservaId: nueva })).status).toBe(201);
    });

    test('nadie paga con la reserva de otro', async () => {
      const reservaId = await reservar('cliente', ['A1']);
      for (const usuario of ['otro', 'admin']) expect((await pagar(usuario, { reservaId })).body.code).toBe('HOLD_EXPIRED');
      expect((await pagar('cliente', { reservaId })).status).toBe(201);
    });

    test.each([
      ['ya empezó', "fecha = CURRENT_DATE - 1", 'SHOWTIME_STARTED'],
      ['se retiró', 'activo = false', 'SHOWTIME_UNAVAILABLE']
    ])('no se paga una función que %s', async (_, cambio, code) => {
      const reservaId = await reservar('cliente', ['A1']);
      await e.query(`UPDATE funciones_cine SET ${cambio} WHERE id = $1`, [e.ids.funcion]);
      expect((await pagar('cliente', { reservaId })).body.code).toBe(code);
    });
  });

  describe('puntos', () => {
    test('descuentan del total y se ganan solo por lo que se paga', async () => {
      await darPuntos('cliente', 300);
      const res = await pagar('cliente', { reservaId: await reservar('cliente', ['A1']), puntos: 200 });
      // 5 × 1.05 × 1.08 = 5.67 - 2.00
      expect(res.body.data).toMatchObject({ total: 3.67, puntosUsados: 200, puntosGanados: 3 });
      expect(await saldo('cliente')).toBe(103);
      const { rows } = await e.query('SELECT total, subtotal, puntos_usados, descuento_puntos FROM ordenes');
      expect(rows).toEqual([{ total: 3.67, subtotal: 5, puntos_usados: 200, descuento_puntos: 2 }]);
    });

    test('si cubren todo no se pide otro método de pago', async () => {
      await darPuntos('cliente', 1000);
      const reservaId = await reservar('cliente', ['A1']);
      expect((await pagar('cliente', { reservaId, puntos: 567 })).body.code).toBe('POINTS_ONLY');
      expect((await pagar('cliente', { reservaId, puntos: 100, metodo: 'puntos' })).body.code).toBe('POINTS_NOT_ENOUGH');
      const res = await pagar('cliente', { reservaId, puntos: 567, metodo: 'puntos' });
      expect(res.body.data).toMatchObject({ total: 0, puntosGanados: 0 });
      expect(await saldo('cliente')).toBe(433);
    });

    test('no se usan más de los que hay ni más de lo que cuesta', async () => {
      await darPuntos('cliente', 1000);
      const reservaId = await reservar('cliente', ['A1']);
      expect((await cotizar('cliente', { reservaId, puntos: 568 })).body.code).toBe('TOO_MANY_POINTS');
      expect((await cotizar('cliente', { reservaId, puntos: 1001 })).body.code).toBe('INSUFFICIENT_POINTS');
    });

    test('dos compras y un canje a la vez no gastan los mismos puntos', async () => {
      await darPuntos('cliente', 100);
      const productos = [{ productoId: combo, cantidad: 1 }];
      await e.query('UPDATE recompensas SET puntos_requeridos = 100, stock = 5 WHERE id = $1', [e.ids.recompensa]);
      await Promise.all([
        pagar('cliente', { productos, puntos: 100, tarjeta: 'aprobada' }),
        pagar('cliente', { productos, puntos: 100, tarjeta: 'aprobada' }),
        e.pedir('post', `/rewards/redeem/${e.ids.recompensa}`, 'cliente')
      ]);
      const { rows } = await e.query(
        "SELECT COALESCE(SUM(puntos) FILTER (WHERE tipo = 'uso'), 0)::int AS usados, MIN(puntos_nuevos) AS minimo FROM transacciones_puntos"
      );
      expect(rows[0]).toEqual({ usados: 100, minimo: 0 });
    });

    test('de la última unidad de una recompensa solo se canjea una', async () => {
      await darPuntos('cliente', 500);
      await darPuntos('otro', 500);
      await e.query('DELETE FROM canjes_recompensas');
      await e.query('UPDATE recompensas SET puntos_requeridos = 10, stock = 1 WHERE id = $1', [e.ids.recompensa]);
      const canjear = (usuario) => e.pedir('post', `/rewards/redeem/${e.ids.recompensa}`, usuario);
      const respuestas = await Promise.all([canjear('cliente'), canjear('cliente'), canjear('otro')]);
      expect(respuestas.filter((r) => r.status < 300)).toHaveLength(1);
      expect((await e.query('SELECT stock FROM recompensas WHERE id = $1', [e.ids.recompensa])).rows[0].stock).toBe(0);
    });

    test('los de bienvenida se dan una vez aunque se pidan juntos', async () => {
      await Promise.all(Array.from({ length: 5 }, () => e.pedir('post', '/points/welcome', 'cliente')));
      expect(await saldo('cliente')).toBe(50);
      // Cuánto valen lo dice el servidor
      expect((await e.pedir('get', '/points', 'cliente')).body.data.valorDolares).toBe(0.5);
    });
  });

  test('un producto retirado del bar no se vende y se dice cuál es', async () => {
    await e.query('UPDATE productos_bar SET disponible = false WHERE id = $1', [combo]);
    const compra = { productos: [{ productoId: palomitas.id, cantidad: 1, tamanoId: palomitas.chico }, { productoId: combo, cantidad: 1 }] };
    for (const res of [await cotizar('cliente', compra), await pagar('cliente', compra)]) {
      expect(res.status).toBe(409);
      expect(res.body.code).toBe('PRODUCT_UNAVAILABLE');
      expect(res.body.fields.map(({ field }) => field)).toEqual(['productos[1]']);
    }
    expect(await contar('ordenes')).toBe(0);
    await e.query('UPDATE productos_bar SET disponible = true WHERE id = $1', [combo]);
  });

  test('un producto con varios tamaños y extras no los repite', async () => {
    await e.query("INSERT INTO producto_extras (producto_id, nombre, precio) VALUES ($1, 'Caramelo', 0.5)", [palomitas.id]);
    const { data } = (await e.pedir('get', '/bar')).body;
    const producto = data.find((p) => p.id === palomitas.id);
    expect(producto.tamanos.map((t) => t.nombre)).toEqual(['Chico', 'Grande']);
    expect(producto.extras.map((x) => x.nombre)).toEqual(['Caramelo', 'Queso']);
  });

  test('un cobro interrumpido se resuelve solo: devuelve los puntos y la reserva', async () => {
    const { reconcile } = require('../../modules/checkout/payments.service');
    await darPuntos('cliente', 100);
    const reservaId = await reservar('cliente', ['A1']);
    const clave = randomUUID();
    // El servidor se detuvo después de apartar los puntos y antes de cobrar
    const tarjetas = require('../../modules/checkout/test-cards');
    jest.spyOn(tarjetas, 'charge').mockRejectedValueOnce(new Error('se detuvo'));
    jest.spyOn(console, 'error').mockImplementation(() => {});
    expect((await pagar('cliente', { clave, reservaId, puntos: 100 })).status).toBe(500);
    jest.restoreAllMocks();
    // Se lee de la base: consultar el pago por la API también lo resuelve
    const estado = async () => (await e.query('SELECT estado FROM pagos WHERE clave = $1', [clave])).rows[0].estado;
    expect([await estado(), await reserva(reservaId), await saldo('cliente')]).toEqual(['en_proceso', 'en_pago', 0]);
    expect((await pagar('cliente', { reservaId })).body.code).toBe('PAYMENT_IN_PROGRESS');

    await reconcile();
    expect(await estado()).toBe('en_proceso');
    await e.query("UPDATE pagos SET fecha_actualizacion = now() - interval '2 minutes'");
    await reconcile();
    expect([await estado(), await reserva(reservaId), await saldo('cliente')]).toEqual(['sin_respuesta', 'activa', 100]);
    expect((await pagar('cliente', { reservaId, puntos: 100 })).status).toBe(201);
  });
});
