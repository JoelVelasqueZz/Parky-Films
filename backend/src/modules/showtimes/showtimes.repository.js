const { one, many } = require('../../shared/db');

// Campo de la API y columna donde se guarda
const COLUMNS = {
  fecha: 'fecha',
  hora: 'hora',
  sala: 'sala',
  precio: 'precio',
  formato: 'formato',
  asientosDisponibles: 'asientos_disponibles',
  activo: 'activo'
};
const FIELDS = Object.keys(COLUMNS);

const STARTED = 'f.fecha + f.hora <= LOCALTIMESTAMP';

/** Un asiento apartado por alguien. Una reserva vencida ya no cuenta, aunque sus filas sigan ahí */
const held = (extra = '') => `EXISTS (
  SELECT 1 FROM reserva_asientos ra JOIN reservas r ON r.id = ra.reserva_id
   WHERE ra.asiento_id = a.id AND (r.estado = 'en_pago' OR (r.estado = 'activa' AND r.vence > now())) ${extra})`;

// Los asientos libres se cuentan en el plano. Si todavía no se creó, son los que ofrece la función
const SEATS_LEFT = `COALESCE(
  (SELECT COUNT(*) FILTER (WHERE NOT a.esta_ocupado AND NOT a.esta_deshabilitado AND NOT ${held()})::int
     FROM asientos a WHERE a.funcion_id = f.id HAVING COUNT(*) > 0),
  f.asientos_disponibles)`;

// Funciones con los datos de su película
const select = (extra = '') => `
  SELECT f.id, f.pelicula_id, f.fecha, f.hora, f.sala, f.precio, ${SEATS_LEFT} AS asientos_disponibles, f.formato, f.activo,
         f.fecha_creacion, ${STARTED} AS empezada,
         p.titulo AS pelicula_titulo, p.poster AS pelicula_poster, p.genero AS pelicula_genero,
         p.rating AS pelicula_rating, p.duracion AS pelicula_duracion${extra}
    FROM funciones_cine f
    JOIN peliculas p ON f.pelicula_id = p.id
   WHERE p.activo = true AND f.activo = true`;

/** Las que ya empezaron solo salen con `includeStarted` */
const list = ({ movieId = null, date = null, includeStarted = false } = {}) =>
  many(
    `${select()} AND ($1::int IS NULL OR f.pelicula_id = $1) AND ($2::date IS NULL OR f.fecha = $2)
        AND ($3 OR NOT (${STARTED}))
      ORDER BY f.fecha ASC, f.hora ASC, f.sala ASC`,
    [movieId, date, includeStarted]
  );

const findDetail = (id) =>
  one(`${select(', p.director AS pelicula_director, p.sinopsis AS pelicula_sinopsis')} AND f.id = $1`, [id]);

/**
 * La función a la venta o, si no se vende, undefined. Con `db` queda bloqueada hasta el final de la transacción:
 * reservar, pagar, cancelar y cambiar una función esperan su turno, y nadie ve los asientos a medio cambiar
 */
const findActive = (id, db) =>
  one(
    `SELECT f.*, ${STARTED} AS empezada, p.titulo AS pelicula_titulo
       FROM funciones_cine f JOIN peliculas p ON p.id = f.pelicula_id
      WHERE f.id = $1 AND f.activo = true AND p.activo = true ${db ? 'FOR NO KEY UPDATE OF f' : ''}`,
    [id],
    db
  );

/** Bloquea la función aunque ya no se venda */
const lock = (id, db) =>
  one(`SELECT f.*, ${SEATS_LEFT} AS asientos_libres FROM funciones_cine f WHERE f.id = $1 FOR NO KEY UPDATE OF f`, [id], db);

const isPast = async (date, time) =>
  (await one('SELECT $1::date + $2::time <= LOCALTIMESTAMP AS pasada', [date, time])).pasada;

/** Otra función activa en la misma sala, fecha y hora */
const findConflict = (sala, date, time, exceptId = null) =>
  one(
    `SELECT id FROM funciones_cine
      WHERE sala = $1 AND fecha = $2 AND hora = $3 AND activo = true AND id IS DISTINCT FROM $4`,
    [sala, date, time, exceptId]
  );

/** Cómo quedaría la función con los cambios pedidos */
const previewChange = (id, { sala, fecha, hora }) =>
  one(
    `SELECT activo, COALESCE($2, sala) AS sala, COALESCE($3::date, fecha)::text AS fecha, COALESCE($4::time, hora)::text AS hora,
            COALESCE($3::date, fecha) + COALESCE($4::time, hora) <> fecha + hora AS cambia_horario,
            COALESCE($3::date, fecha) + COALESCE($4::time, hora) <= LOCALTIMESTAMP AS pasada
       FROM funciones_cine WHERE id = $1`,
    [id, sala, fecha, hora]
  );

const create = ({ peliculaId, fecha, hora, sala, precio, formato, asientosDisponibles }) =>
  one(
    `INSERT INTO funciones_cine (pelicula_id, fecha, hora, sala, precio, formato, asientos_disponibles)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING id, pelicula_id, fecha, hora, sala, precio, formato, asientos_disponibles, fecha_creacion`,
    [peliculaId, fecha, hora, sala, precio, formato, asientosDisponibles]
  );

/** Cambia solo los campos que llegan */
const update = (id, changes, db) => {
  const changed = FIELDS.filter((field) => changes[field] !== undefined);
  return one(
    `UPDATE funciones_cine
        SET ${changed.map((field, i) => `${COLUMNS[field]} = $${i + 1}`).join(', ')}
      WHERE id = $${changed.length + 1}
      RETURNING id, pelicula_id, fecha, hora, sala, precio, formato, asientos_disponibles, activo`,
    [...changed.map((field) => changes[field]), id],
    db
  );
};

/** La función no se borra: queda inactiva */
const deactivate = (id) => one('UPDATE funciones_cine SET activo = false WHERE id = $1 RETURNING id, sala, fecha, hora', [id]);

// ==================== ASIENTOS ====================

const countSeats = async (showtimeId, db) =>
  (await one('SELECT COUNT(*) AS total FROM asientos WHERE funcion_id = $1', [showtimeId], db)).total;

const addSeats = (showtimeId, seats, db) =>
  db.query(
    `INSERT INTO asientos (funcion_id, fila, numero, es_vip, precio, esta_ocupado, esta_deshabilitado)
     SELECT $1, s.fila, s.numero, s.vip, s.precio, false, s.deshabilitado
       FROM jsonb_to_recordset($2) AS s(fila text, numero int, vip boolean, precio numeric, deshabilitado boolean)`,
    [showtimeId, JSON.stringify(seats)]
  );

/** `estaReservado`: lo tiene apartado otra persona. La reserva propia no se marca */
const listSeats = (showtimeId, userId = null) =>
  many(
    `SELECT a.id, a.fila, a.numero, a.es_vip, a.esta_ocupado, a.esta_deshabilitado, a.precio, CONCAT(a.fila, a.numero) AS seat_id,
            ${held('AND r.usuario_id IS DISTINCT FROM $2')} AS esta_reservado
       FROM asientos a
      WHERE a.funcion_id = $1
      ORDER BY a.fila ASC, a.numero ASC`,
    [showtimeId, userId]
  );

/** Hay entradas vendidas o reservadas */
const hasTakenSeats = async (showtimeId, db) =>
  (await one(`SELECT EXISTS (SELECT 1 FROM asientos a WHERE a.funcion_id = $1 AND (a.esta_ocupado OR ${held()})) AS hay`, [showtimeId], db))
    .hay;

const removeSeats = (showtimeId, db) => db.query('DELETE FROM asientos WHERE funcion_id = $1', [showtimeId]);

/** Los asientos sin vender toman el precio nuevo. Los vendidos conservan el que se pagó */
const repriceSeats = (showtimeId, price, vipMultiplier, db) =>
  db.query(
    `UPDATE asientos SET precio = CASE WHEN es_vip THEN ROUND($2::numeric * $3::numeric, 2) ELSE $2 END
      WHERE funcion_id = $1 AND NOT esta_ocupado`,
    [showtimeId, price, vipMultiplier]
  );

module.exports = {
  FIELDS,
  list,
  findDetail,
  findActive,
  lock,
  isPast,
  findConflict,
  previewChange,
  create,
  update,
  deactivate,
  countSeats,
  addSeats,
  listSeats,
  hasTakenSeats,
  removeSeats,
  repriceSeats
};
