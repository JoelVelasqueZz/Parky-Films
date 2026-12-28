const { query, one, many } = require('../../shared/db');

const FROM = `
  FROM historial h
  JOIN peliculas p ON h.pelicula_id = p.id`;

// Condiciones de una lista: la persona y, si llegan, el tipo de actividad y las fechas
const where = (userId, { tipoAccion, fechaDesde, fechaHasta }) => {
  const params = [userId];
  let sql = 'WHERE h.usuario_id = $1 AND p.activo = true';
  if (tipoAccion && tipoAccion !== 'todas') sql += ` AND h.tipo_accion = $${params.push(tipoAccion)}`;
  if (fechaDesde) sql += ` AND h.fecha_vista >= $${params.push(fechaDesde)}`;
  if (fechaHasta) sql += ` AND h.fecha_vista < $${params.push(fechaHasta)}::date + 1`;
  return { sql, params };
};

const list = (userId, filters, limit, offset) => {
  const { sql, params } = where(userId, filters);
  return many(
    `SELECT h.id, h.pelicula_id, h.tipo_accion, h.fecha_vista,
            p.titulo, p.poster, p.genero, p.anio, p.rating, p.director, p.duracion
     ${FROM}
     ${sql}
     ORDER BY h.fecha_vista DESC
     LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
    [...params, limit, offset]
  );
};

const count = async (userId, filters) => {
  const { sql, params } = where(userId, filters);
  return (await one(`SELECT COUNT(*) AS total ${FROM} ${sql}`, params)).total;
};

/** La misma actividad, anotada hace menos de 30 segundos. La hora la pone la base, como en `add` */
const findRecent = (userId, movieId, action) =>
  one(
    `SELECT id FROM historial
      WHERE usuario_id = $1 AND pelicula_id = $2 AND tipo_accion = $3 AND fecha_vista > CURRENT_TIMESTAMP - INTERVAL '30 seconds'
      LIMIT 1`,
    [userId, movieId, action]
  );

const add = (userId, movieId, action, db) =>
  one(
    `INSERT INTO historial (usuario_id, pelicula_id, tipo_accion, fecha_vista)
     VALUES ($1, $2, $3, CURRENT_TIMESTAMP)
     RETURNING id, usuario_id, pelicula_id, tipo_accion, fecha_vista`,
    [userId, movieId, action],
    db
  );

const removeAll = async (userId) => (await query('DELETE FROM historial WHERE usuario_id = $1', [userId])).rowCount;

// ==================== ESTADÍSTICAS ====================

const totals = (userId) =>
  one(
    `SELECT COUNT(*) AS total_actividades,
            COUNT(CASE WHEN tipo_accion = 'vista' THEN 1 END) AS total_vistas,
            COUNT(CASE WHEN tipo_accion = 'comprada' THEN 1 END) AS total_compradas,
            COUNT(DISTINCT p.genero) AS generos_diferentes,
            MAX(h.fecha_vista) AS ultima_actividad
     ${FROM}
      WHERE h.usuario_id = $1 AND p.activo = true`,
    [userId]
  );

const topGenre = (userId) =>
  one(
    `SELECT p.genero, COUNT(*) AS cantidad
     ${FROM}
      WHERE h.usuario_id = $1 AND p.activo = true
      GROUP BY p.genero
      ORDER BY cantidad DESC
      LIMIT 1`,
    [userId]
  );

const activityByDay = (userId) =>
  many(
    `SELECT DATE(fecha_vista) AS fecha, COUNT(*) AS actividades
       FROM historial
      WHERE usuario_id = $1 AND fecha_vista >= CURRENT_DATE - INTERVAL '7 days'
      GROUP BY DATE(fecha_vista)
      ORDER BY fecha DESC`,
    [userId]
  );

module.exports = { list, count, findRecent, add, removeAll, totals, topGenre, activityByDay };
