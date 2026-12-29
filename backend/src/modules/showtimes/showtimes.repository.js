const { one, many } = require('../../shared/db');
const { showtimeFilters } = require('./showtimes.filters');

// Campo de la API y columna donde se guarda
const COLUMNS = {
  fecha: 'fecha',
  hora: 'hora',
  sala: 'sala',
  precio: 'precio',
  formato: 'formato',
  idioma: 'idioma',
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

// Lo que dura si la película no lo dice
const DEFAULT_MINUTES = 150;
const MINUTES = `COALESCE(p.duracion_minutos, ${DEFAULT_MINUTES})`;

// Funciones con los datos de su película
const select = (extra = '') => `
  SELECT f.id, f.pelicula_id, f.fecha, f.hora, f.sala, f.precio, ${SEATS_LEFT} AS asientos_disponibles, f.formato, f.idioma,
         f.activo, f.estado, f.fecha_creacion, ${STARTED} AS empezada,
         (f.fecha + f.hora + make_interval(mins => ${MINUTES}))::time AS hora_fin,
         p.clasificacion, p.duracion_minutos AS pelicula_duracion_minutos,
         p.titulo AS pelicula_titulo, p.poster AS pelicula_poster, p.genero AS pelicula_genero,
         p.rating AS pelicula_rating, p.duracion AS pelicula_duracion${extra}
    FROM funciones_cine f
    JOIN peliculas p ON f.pelicula_id = p.id
   WHERE p.activo = true AND f.activo = true`;

/** Las que ya empezaron o se cancelaron solo salen con `includeStarted`, para el panel */
const list = ({ movieId = null, includeStarted = false, ...filters } = {}) => {
  const params = [movieId, includeStarted];
  let sql = showtimeFilters(filters, params);
  if (filters.clasificacion) sql += ` AND p.clasificacion = $${params.push(filters.clasificacion)}`;
  return many(
    `${select()} AND ($1::int IS NULL OR f.pelicula_id = $1) AND ($2 OR (NOT (${STARTED}) AND f.estado = 'programada'))${sql}
      ORDER BY f.fecha ASC, f.hora ASC, f.sala ASC`,
    params
  );
};

const findDetail = (id) =>
  one(`${select(', p.director AS pelicula_director, p.sinopsis AS pelicula_sinopsis')} AND f.id = $1`, [id]);

/**
 * La función a la venta o, si no se vende, undefined. Con `db` queda bloqueada hasta el final de la transacción:
 * reservar, pagar, cancelar y cambiar una función esperan su turno, y nadie ve los asientos a medio cambiar
 */
const findActive = (id, db) =>
  one(
    `SELECT f.*, ${STARTED} AS empezada, p.titulo AS pelicula_titulo, p.clasificacion
       FROM funciones_cine f JOIN peliculas p ON p.id = f.pelicula_id
      WHERE f.id = $1 AND f.activo = true AND f.estado = 'programada' AND p.activo = true ${db ? 'FOR NO KEY UPDATE OF f' : ''}`,
    [id],
    db
  );

/** Bloquea la función aunque ya no se venda */
const lock = (id, db) =>
  one(`SELECT f.*, ${SEATS_LEFT} AS asientos_libres FROM funciones_cine f WHERE f.id = $1 FOR NO KEY UPDATE OF f`, [id], db);

const isPast = async (date, time, db) =>
  (await one('SELECT $1::date + $2::time <= LOCALTIMESTAMP AS pasada', [date, time], db)).pasada;

/** Quien programa en la misma sala espera su turno: así dos no ven la sala libre a la vez */
const lockRoom = (sala, db) => db.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`sala:${sala}`]);

/** Otra función cuya proyección o limpieza se cruza con la que empezaría en ese momento */
const findOverlap = ({ sala, fecha, hora, peliculaId, exceptId = null }, cleaningMinutes, db) =>
  one(
    `WITH nueva AS (
       SELECT $2::date + $3::time AS inicio,
              $2::date + $3::time + make_interval(
                mins => COALESCE((SELECT duracion_minutos FROM peliculas WHERE id = $4), ${DEFAULT_MINUTES}) + $6) AS libre
     )
     SELECT f.id, f.fecha, f.hora, p.titulo
       FROM funciones_cine f JOIN peliculas p ON p.id = f.pelicula_id, nueva n
      WHERE f.sala = $1 AND f.activo AND p.activo AND f.estado = 'programada' AND f.id IS DISTINCT FROM $5
        AND f.fecha BETWEEN $2::date - 1 AND $2::date + 1
        AND f.fecha + f.hora < n.libre
        AND f.fecha + f.hora + make_interval(mins => ${MINUTES} + $6) > n.inicio
      ORDER BY f.fecha, f.hora LIMIT 1`,
    [sala, fecha, hora, peliculaId, exceptId, cleaningMinutes],
    db
  );

/** Las salas donde a una película le quedan funciones */
const roomsOfMovie = async (movieId, db) =>
  (
    await many(
      `SELECT DISTINCT sala FROM funciones_cine
        WHERE pelicula_id = $1 AND activo AND estado = 'programada' AND fecha >= CURRENT_DATE - 1
        ORDER BY sala`,
      [movieId],
      db
    )
  ).map((row) => row.sala);

/** Primera función por venir de la película que se cruza con otra, contando la limpieza */
const findMovieClash = (movieId, cleaningMinutes, db) =>
  one(
    `SELECT f.sala, f.fecha, f.hora, o.hora AS otra_hora, op.titulo AS otra
       FROM funciones_cine f JOIN peliculas p ON p.id = f.pelicula_id
       JOIN funciones_cine o ON o.sala = f.sala AND o.id <> f.id AND o.fecha BETWEEN f.fecha - 1 AND f.fecha + 1
       JOIN peliculas op ON op.id = o.pelicula_id
      WHERE f.pelicula_id = $1 AND f.activo AND f.estado = 'programada' AND f.fecha + f.hora > LOCALTIMESTAMP
        AND o.activo AND op.activo AND o.estado = 'programada'
        AND o.fecha + o.hora >= f.fecha + f.hora
        AND o.fecha + o.hora < f.fecha + f.hora + make_interval(mins => ${MINUTES} + $2)
      ORDER BY f.fecha, f.hora LIMIT 1`,
    [movieId, cleaningMinutes],
    db
  );

/** Hay compras vivas o un pago a medias para esta función */
/** Ya se validó alguna entrada en la puerta */
const hasEntries = async (id, db) =>
  (await one('SELECT EXISTS (SELECT 1 FROM entrada_usos WHERE funcion_id = $1) AS hay', [id], db)).hay;

const hasSales = async (id, db) =>
  (
    await one(
      `SELECT EXISTS (
         SELECT 1 FROM orden_items_peliculas i JOIN ordenes o ON o.id = i.orden_id
          WHERE i.funcion_id = $1 AND o.estado IN ('completada', 'pendiente')
       ) OR EXISTS (SELECT 1 FROM reservas WHERE funcion_id = $1 AND estado = 'en_pago') AS hay`,
      [id],
      db
    )
  ).hay;

const hasPaymentInProgress = async (id, db) =>
  (await one(`SELECT EXISTS (SELECT 1 FROM reservas WHERE funcion_id = $1 AND estado = 'en_pago') AS hay`, [id], db)).hay;

const hasFinished = async (id, db) =>
  (
    await one(
      `SELECT f.fecha + f.hora + make_interval(mins => ${MINUTES}) <= LOCALTIMESTAMP AS terminada
         FROM funciones_cine f JOIN peliculas p ON p.id = f.pelicula_id WHERE f.id = $1`,
      [id],
      db
    )
  ).terminada;

const markCancelled = (id, reason, db) =>
  db.query(`UPDATE funciones_cine SET estado = 'cancelada', motivo_cancelacion = $2, cancelada_en = now() WHERE id = $1`, [
    id,
    reason
  ]);

/** La película tiene funciones por venir con entradas vendidas */
const hasUpcomingSales = async (movieId) =>
  (
    await one(
      `SELECT EXISTS (
         SELECT 1 FROM funciones_cine f
           JOIN orden_items_peliculas i ON i.funcion_id = f.id
           JOIN ordenes o ON o.id = i.orden_id
          WHERE f.pelicula_id = $1 AND f.activo AND f.estado = 'programada' AND NOT (${STARTED})
            AND o.estado IN ('completada', 'pendiente')
       ) AS hay`,
      [movieId]
    )
  ).hay;

const releaseHolds = (id, db) => db.query("UPDATE reservas SET estado = 'liberada' WHERE funcion_id = $1 AND estado = 'activa'", [id]);

const create = ({ peliculaId, fecha, hora, sala, precio, formato, idioma, asientosDisponibles }, db) =>
  one(
    `INSERT INTO funciones_cine (pelicula_id, fecha, hora, sala, precio, formato, idioma, asientos_disponibles)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     RETURNING id, pelicula_id, fecha, hora, sala, precio, formato, idioma, asientos_disponibles, fecha_creacion`,
    [peliculaId, fecha, hora, sala, precio, formato, idioma, asientosDisponibles],
    db
  );

/** Cambia solo los campos que llegan */
const update = (id, changes, db) => {
  const changed = FIELDS.filter((field) => changes[field] !== undefined);
  return one(
    `UPDATE funciones_cine
        SET ${changed.map((field, i) => `${COLUMNS[field]} = $${i + 1}`).join(', ')}
      WHERE id = $${changed.length + 1}
      RETURNING id, pelicula_id, fecha, hora, sala, precio, formato, idioma, asientos_disponibles, activo`,
    [...changed.map((field) => changes[field]), id],
    db
  );
};

/** La función no se borra: queda inactiva */
const deactivate = (id, db) => one('UPDATE funciones_cine SET activo = false WHERE id = $1 RETURNING id, sala, fecha, hora', [id], db);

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
  hasPaymentInProgress,
  hasFinished,
  markCancelled,
  DEFAULT_MINUTES,
  FIELDS,
  list,
  findDetail,
  findActive,
  lock,
  isPast,
  lockRoom,
  findOverlap,
  roomsOfMovie,
  findMovieClash,
  DEFAULT_MINUTES,
  hasEntries,
  hasSales,
  hasUpcomingSales,
  releaseHolds,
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
