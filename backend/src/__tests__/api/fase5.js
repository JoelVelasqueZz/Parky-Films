// Ayudas de las pruebas de aceptación de la fase 5: preparan funciones y compran como lo haría una persona.
const { randomUUID } = require('crypto');
const { crearEntorno } = require('./entorno');

async function crearCine(variables) {
  const e = await crearEntorno(variables);
  const dato = async (sql, params) => (await e.query(sql, params)).rows[0];

  /** Sin los límites de intentos, que tienen su propia prueba */
  const sinLimites = () => {
    const limits = require('../../shared/middleware/limits');
    for (const { id } of Object.values(e.usuarios)) limits.compra.resetKey(String(id));
  };

  const crearPelicula = async ({ titulo = 'Otra película', minutos = 120, clasificacion = 'TP', estreno = -30 } = {}) =>
    (
      await dato(
        `INSERT INTO peliculas (titulo, sinopsis, fecha_estreno, genero, anio, director, duracion_minutos, clasificacion)
         VALUES ($1, 'Sinopsis', CURRENT_DATE + $2::int, 'Drama', 2026, 'Directora', $3, $4) RETURNING id`,
        [titulo, estreno, minutos, clasificacion]
      )
    ).id;

  let sala = 0;
  /** Una función que empieza dentro de `minutos`, con seis asientos (A5 y A6 son VIP) */
  const crearFuncion = async ({ minutos = 3 * 24 * 60, pelicula, precio = 5, enSala, formato = '2D', idioma = 'doblada' } = {}) => {
    const { id } = await dato(
      `INSERT INTO funciones_cine (pelicula_id, fecha, hora, sala, precio, formato, idioma, asientos_disponibles)
       VALUES ($1, (LOCALTIMESTAMP + make_interval(mins => $2))::date,
               date_trunc('minute', LOCALTIMESTAMP + make_interval(mins => $2))::time, $3, $4, $5, $6, 6) RETURNING id`,
      [pelicula ?? (await crearPelicula()), minutos, enSala ?? `Sala ${(sala++ % 5) + 1}`, precio, formato, idioma]
    );
    await e.query(
      `INSERT INTO asientos (funcion_id, fila, numero, precio, es_vip)
       SELECT $1, 'A', n, CASE WHEN n > 4 THEN $2::numeric * 1.5 ELSE $2::numeric END, n > 4 FROM generate_series(1, 6) n`,
      [id, precio]
    );
    return id;
  };

  const mover = (funcionId, minutos) =>
    e.query(
      `UPDATE funciones_cine SET fecha = (LOCALTIMESTAMP + make_interval(mins => $2))::date,
              hora = date_trunc('minute', LOCALTIMESTAMP + make_interval(mins => $2))::time WHERE id = $1`,
      [funcionId, minutos]
    );

  const asientos = async (funcionId) =>
    Object.fromEntries(
      (await e.query('SELECT id, fila || numero AS asiento FROM asientos WHERE funcion_id = $1', [funcionId])).rows.map((r) => [
        r.asiento,
        r.id
      ])
    );

  const reservar = async (usuario, funcionId, lista) => {
    const mapa = await asientos(funcionId);
    return e.pedir('post', '/holds', usuario, {
      funcionId,
      asientos: lista.map((texto) => {
        const [nombre, tipoEntrada = 'adulto'] = texto.split(':');
        return { asientoId: mapa[nombre], tipoEntrada };
      })
    });
  };

  const pago = (cambios) => ({
    clave: randomUUID(),
    metodo: 'tarjeta',
    tarjeta: 'aprobada',
    cliente: { nombre: 'Ana Prueba', email: 'ana@cine.test' },
    ...cambios
  });

  /** Reserva (si hay función) y paga. Devuelve la respuesta del pago y el id de la orden */
  const comprar = async (usuario, { funcionId, lista = ['A1'], productos, puntos, ...resto } = {}) => {
    sinLimites();
    let reservaId;
    if (funcionId) {
      const reserva = await reservar(usuario, funcionId, lista);
      if (reserva.status >= 300) return reserva;
      reservaId = reserva.body.data.id;
    }
    const respuesta = await e.pedir('post', '/checkout/payments', usuario, pago({ reservaId, productos, puntos, ...resto }));
    respuesta.ordenId = respuesta.body.data?.ordenId;
    return respuesta;
  };

  const detalle = async (usuario, ordenId) => (await e.pedir('get', `/orders/${ordenId}`, usuario)).body.data;

  const darPuntos = (usuario, puntos) =>
    e.query(
      `INSERT INTO puntos_usuario (usuario_id, puntos_actuales, total_ganados) VALUES ($1, $2, $2)
       ON CONFLICT (usuario_id) DO UPDATE SET puntos_actuales = $2`,
      [e.usuarios[usuario].id, puntos]
    );
  const saldo = async (usuario) => (await e.pedir('get', '/points', usuario)).body.data.puntosActuales;

  /** Una cuenta con rol empleado, dado por el administrador */
  const hacerEmpleado = (usuario = 'temporal') =>
    e.pedir('put', `/users/${e.usuarios[usuario].id}`, 'admin', { role: 'empleado' });

  const hoy = async (dias = 0) => (await dato('SELECT (CURRENT_DATE + $1::int)::text AS dia', [dias])).dia;

  return { ...e, dato, crearPelicula, crearFuncion, mover, asientos, reservar, pago, comprar, detalle, darPuntos, saldo, hacerEmpleado, hoy, sinLimites };
}

module.exports = { crearCine };
