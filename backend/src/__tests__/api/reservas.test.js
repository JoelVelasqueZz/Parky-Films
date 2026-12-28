/** Reserva de asientos: quién los tiene, por cuánto tiempo y cuándo quedan libres */
const { crearEntorno } = require('./entorno');

describe('Reservas', () => {
  let e;
  let asientos; // { A1: id, … }: A1 está vendido y A9 no se ofrece
  beforeAll(async () => {
    e = await crearEntorno();
    await e.query(
      `INSERT INTO asientos (funcion_id, fila, numero, precio, es_vip, esta_deshabilitado)
       SELECT $1, 'A', n, CASE WHEN n = 5 THEN 7.55 ELSE 5 END, n = 5, n = 9 FROM generate_series(3, 9) n`,
      [e.ids.funcion]
    );
    const { rows } = await e.query('SELECT id, fila || numero AS asiento FROM asientos WHERE funcion_id = $1', [e.ids.funcion]);
    asientos = Object.fromEntries(rows.map((fila) => [fila.asiento, fila.id]));
  });
  afterEach(() => e.query('DELETE FROM reservas'));
  afterAll(() => e.cerrar());

  const elegir = (lista) =>
    lista.map((asiento) => {
      const [nombre, tipoEntrada] = asiento.split(':');
      return { asientoId: asientos[nombre], ...(tipoEntrada && { tipoEntrada }) };
    });
  const reservar = (usuario, lista, funcionId = e.ids.funcion) =>
    e.pedir('post', '/holds', usuario, { funcionId, asientos: elegir(lista) });
  const actual = async (usuario) => (await e.pedir('get', '/holds/current', usuario)).body.data;
  const vencer = () => e.query("UPDATE reservas SET vence = now() - interval '1 second'");
  const libres = async () => {
    const { data } = (await e.pedir('get', '/functions')).body;
    return data.find((funcion) => funcion.id === e.ids.funcion).asientosDisponibles;
  };

  test('aparta los asientos diez minutos, con el precio de cada tipo de entrada', async () => {
    const antes = await libres();
    const res = await reservar('cliente', ['A2', 'A3:nino', 'A4:tercera_edad', 'A5:discapacidad']);
    expect(res.status).toBe(201);
    const { data } = res.body;
    expect(data.asientos.map((a) => [a.asiento, a.tipoEntrada, a.precio])).toEqual([
      ['A2', 'adulto', 5],
      ['A3', 'nino', 3.75],
      ['A4', 'tercera_edad', 2.5],
      ['A5', 'discapacidad', 3.78]
    ]);
    expect(new Date(data.vence) - new Date(data.horaServidor)).toBe(10 * 60 * 1000);
    expect(await libres()).toBe(antes - 4);
    expect(await actual('cliente')).toMatchObject({ id: data.id, vence: data.vence });
  });

  test('quien reserva ve libres los suyos y los demás los ven reservados', async () => {
    await reservar('cliente', ['A2']);
    const reservado = async (usuario) =>
      (await e.pedir('get', `/functions/${e.ids.funcion}/seats`, usuario)).body.data.find((a) => a.seatId === 'A2').estaReservado;
    expect(await reservado('cliente')).toBe(false);
    expect(await reservado('otro')).toBe(true);
    expect(await reservado()).toBe(true);
  });

  test('si falta uno no aparta ninguno', async () => {
    await reservar('cliente', ['A3']);
    const res = await reservar('otro', ['A2', 'A3']);
    expect(res.status).toBe(409);
    expect(res.body).toMatchObject({ code: 'SEATS_TAKEN', error: 'El asiento A3 ya no está libre' });
    expect(await actual('otro')).toBeNull();
  });

  test('dos personas a la vez por el mismo asiento: solo una lo consigue', async () => {
    for (let vuelta = 0; vuelta < 8; vuelta++) {
      const respuestas = await Promise.all([reservar('cliente', ['A2', 'A3']), reservar('otro', ['A3', 'A2'])]);
      expect(respuestas.map((r) => r.status).sort()).toEqual([201, 409]);
      await e.query('DELETE FROM reservas');
    }
  });

  test('la misma persona desde dos pestañas a la vez se queda con una sola reserva', async () => {
    const respuestas = await Promise.all([reservar('cliente', ['A2']), reservar('cliente', ['A3'])]);
    expect(respuestas.map((r) => r.status)).toEqual([201, 201]);
    const { rows } = await e.query("SELECT id FROM reservas WHERE estado = 'activa'");
    expect(rows).toHaveLength(1);
    expect((await e.query('SELECT 1 FROM reserva_asientos')).rowCount).toBe(1);
  });

  test('cambiar de asientos suelta los anteriores y no reinicia el tiempo', async () => {
    const primera = (await reservar('cliente', ['A2', 'A3'])).body.data;
    const segunda = (await reservar('cliente', ['A3:nino', 'A4'])).body.data;
    expect(segunda).toMatchObject({ id: primera.id, vence: primera.vence });
    expect((await reservar('otro', ['A2'])).status).toBe(201);
    expect((await reservar('otro', ['A3'])).status).toBe(409);
  });

  test('una reserva vencida deja los asientos libres al momento', async () => {
    const antes = await libres();
    const { id } = (await reservar('cliente', ['A2'])).body.data;
    await vencer();
    expect(await actual('cliente')).toBeNull();
    expect(await libres()).toBe(antes);
    expect((await reservar('otro', ['A2'])).status).toBe(201);
    // Volver a reservar empieza de nuevo, con otro tiempo
    const nueva = (await reservar('cliente', ['A3'])).body.data;
    expect(nueva.id).not.toBe(id);
    expect(new Date(nueva.vence) > new Date()).toBe(true);
  });

  test('salir libera los asientos, repetirlo no falla y nadie libera los de otro', async () => {
    const { id } = (await reservar('cliente', ['A2'])).body.data;
    expect((await e.pedir('delete', `/holds/${id}`, 'otro')).status).toBe(404);
    expect((await e.pedir('delete', `/holds/${id}`, 'admin')).status).toBe(404);
    expect((await e.pedir('delete', `/holds/${id}`, 'cliente')).body.data.estado).toBe('liberada');
    expect((await e.pedir('delete', `/holds/${id}`, 'cliente')).status).toBe(200);
    expect((await reservar('otro', ['A2'])).status).toBe(201);
  });

  test('mientras se cobra no vence, no cambia y no se libera', async () => {
    const { id } = (await reservar('cliente', ['A2'])).body.data;
    await e.query("UPDATE reservas SET estado = 'en_pago', vence = now() - interval '1 minute'");
    expect((await reservar('otro', ['A2'])).status).toBe(409);
    expect((await reservar('cliente', ['A3'])).body.code).toBe('PAYMENT_IN_PROGRESS');
    expect((await e.pedir('delete', `/holds/${id}`, 'cliente')).status).toBe(409);
  });

  test.each([
    ['vendido', ['A1'], 409],
    ['que no se ofrece', ['A9'], 400],
    ['repetido', ['A2', 'A2'], 400],
    ['con un tipo inventado', ['A2:gratis'], 400],
    ['ninguno', [], 400]
  ])('no reserva un asiento %s', async (_, lista, estado) => {
    expect((await reservar('cliente', lista)).status).toBe(estado);
  });

  test('respeta el límite de entradas del panel', async () => {
    const { clearSettingsCache } = require('../../shared/settings/settings.service');
    await e.query("UPDATE configuracion_sistema SET valor = '2' WHERE clave = 'compra_max_entradas'");
    clearSettingsCache();
    const res = await reservar('cliente', ['A2', 'A3', 'A4']);
    await e.query("UPDATE configuracion_sistema SET valor = '10' WHERE clave = 'compra_max_entradas'");
    clearSettingsCache();
    expect(res.body).toMatchObject({ code: 'TOO_MANY_SEATS', error: 'Puedes elegir hasta 2 asientos por compra' });
  });

  describe('funciones', () => {
    const crear = async (cuando) =>
      (
        await e.query(
          `INSERT INTO funciones_cine (pelicula_id, fecha, hora, sala, precio, asientos_disponibles)
           SELECT $1, t::date, t::time, 'Sala 4', 10, 40 FROM (SELECT LOCALTIMESTAMP + $2::interval AS t) x RETURNING id`,
          [e.ids.pelicula, cuando]
        )
      ).rows[0].id;
    const lista = async (ruta, usuario) => (await e.pedir('get', ruta, usuario)).body.data.map((f) => f.id);

    test('una función que ya empezó no se lista, no muestra su mapa y no se reserva', async () => {
      const id = await crear('-1 minute');
      const { rows } = await e.query(`INSERT INTO asientos (funcion_id, fila, numero, precio) VALUES ($1, 'A', 1, 5) RETURNING id`, [id]);
      const {
        rows: [{ hoy }]
      } = await e.query('SELECT fecha::text AS hoy FROM funciones_cine WHERE id = $1', [id]);
      for (const ruta of ['/functions', `/functions/movie/${e.ids.pelicula}`, `/functions/date/${hoy}`]) {
        expect(await lista(ruta)).not.toContain(id);
        expect(await lista(`${ruta}?incluirPasadas=true`, 'cliente')).not.toContain(id);
        expect(await lista(`${ruta}?incluirPasadas=true`, 'admin')).toContain(id);
      }
      expect((await e.pedir('get', `/functions/${id}/seats`)).body.code).toBe('SHOWTIME_STARTED');
      const res = await e.pedir('post', '/holds', 'cliente', { funcionId: id, asientos: [{ asientoId: rows[0].id }] });
      expect(res.body.code).toBe('SHOWTIME_STARTED');
    });

    test('dos personas que abren el mapa a la vez no lo crean dos veces', async () => {
      const id = await crear('5 days');
      const respuestas = await Promise.all(Array.from({ length: 4 }, () => e.pedir('get', `/functions/${id}/seats`)));
      expect(respuestas.map((r) => r.status)).toEqual([200, 200, 200, 200]);
      const { rows } = await e.query('SELECT COUNT(*)::int AS n FROM asientos WHERE funcion_id = $1 AND NOT esta_deshabilitado', [id]);
      expect(rows[0].n).toBe(40);
    });

    test('cambiar el precio o la cantidad actualiza los asientos sin vender', async () => {
      const id = await crear('6 days');
      const mapa = async () => (await e.pedir('get', `/functions/${id}/seats`)).body.data;
      const [primero] = await mapa();
      await e.query('UPDATE asientos SET esta_ocupado = true WHERE id = $1', [primero.id]);

      expect((await e.pedir('put', `/functions/${id}`, 'admin', { precio: 20 })).status).toBe(200);
      const cambiados = await mapa();
      expect(cambiados.find((a) => a.id === primero.id).precio).toBe(10);
      expect(new Set(cambiados.filter((a) => a.id !== primero.id).map((a) => a.precio))).toEqual(new Set([20, 30]));

      // Con entradas vendidas no se rehace el mapa; sin cambiar la cantidad, lo demás se guarda
      expect((await e.pedir('put', `/functions/${id}`, 'admin', { asientosDisponibles: 60 })).status).toBe(409);
      expect((await e.pedir('put', `/functions/${id}`, 'admin', { asientosDisponibles: 39, precio: 20 })).status).toBe(200);
      await e.query('UPDATE asientos SET esta_ocupado = false WHERE id = $1', [primero.id]);
      expect((await e.pedir('put', `/functions/${id}`, 'admin', { asientosDisponibles: 60 })).status).toBe(200);
      expect((await mapa()).filter((a) => !a.estaDeshabilitado)).toHaveLength(60);
    });
  });
});
