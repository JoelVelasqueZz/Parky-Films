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

// Funciones con los datos de su película
const select = (extra = '') => `
  SELECT f.id, f.pelicula_id, f.fecha, f.hora, f.sala, f.precio, f.asientos_disponibles, f.formato, f.activo, f.fecha_creacion,
         p.titulo AS pelicula_titulo, p.poster AS pelicula_poster, p.genero AS pelicula_genero,
         p.rating AS pelicula_rating, p.duracion AS pelicula_duracion${extra}
    FROM funciones_cine f
    JOIN peliculas p ON f.pelicula_id = p.id
   WHERE p.activo = true AND f.activo = true`;

const listActive = () => many(`${select()} ORDER BY f.fecha ASC, f.hora ASC`);

const listUpcomingByMovie = (movieId) =>
  many(`${select()} AND f.pelicula_id = $1 AND f.fecha >= CURRENT_DATE ORDER BY f.fecha ASC, f.hora ASC`, [movieId]);

const listByDate = (date) => many(`${select()} AND f.fecha = $1 ORDER BY f.hora ASC, f.sala ASC`, [date]);

const findDetail = (id) =>
  one(`${select(', p.director AS pelicula_director, p.sinopsis AS pelicula_sinopsis')} AND f.id = $1`, [id]);

const findActive = (id) => one('SELECT * FROM funciones_cine WHERE id = $1 AND activo = true', [id]);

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
const update = (id, changes) => {
  const changed = FIELDS.filter((field) => changes[field] !== undefined);
  return one(
    `UPDATE funciones_cine
        SET ${changed.map((field, i) => `${COLUMNS[field]} = $${i + 1}`).join(', ')}
      WHERE id = $${changed.length + 1}
      RETURNING id, pelicula_id, fecha, hora, sala, precio, formato, asientos_disponibles, activo`,
    [...changed.map((field) => changes[field]), id]
  );
};

/** La función no se borra: queda inactiva */
const deactivate = (id) => one('UPDATE funciones_cine SET activo = false WHERE id = $1 RETURNING id, sala, fecha, hora', [id]);

// ==================== ASIENTOS ====================

const countSeats = async (showtimeId) =>
  (await one('SELECT COUNT(*) AS total FROM asientos WHERE funcion_id = $1', [showtimeId])).total;

const addSeat = ({ funcionId, fila, numero, esVip, precio, deshabilitado }) =>
  one(
    `INSERT INTO asientos (funcion_id, fila, numero, es_vip, precio, esta_ocupado, esta_deshabilitado)
     VALUES ($1, $2, $3, $4, $5, false, $6)
     RETURNING id`,
    [funcionId, fila, numero, esVip, precio, deshabilitado]
  );

const listSeats = (showtimeId) =>
  many(
    `SELECT id, fila, numero, es_vip, esta_ocupado, esta_deshabilitado, precio, CONCAT(fila, numero) AS seat_id
       FROM asientos
      WHERE funcion_id = $1
      ORDER BY fila ASC, numero ASC`,
    [showtimeId]
  );

module.exports = {
  FIELDS,
  listActive,
  listUpcomingByMovie,
  listByDate,
  findDetail,
  findActive,
  isPast,
  findConflict,
  previewChange,
  create,
  update,
  deactivate,
  countSeats,
  addSeat,
  listSeats
};
