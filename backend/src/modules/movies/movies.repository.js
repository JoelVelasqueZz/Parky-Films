const { query, one, many } = require('../../shared/db');
const { showtimeFilters } = require('../showtimes/showtimes.filters');

const ON_SALE = `f.pelicula_id = p.id AND f.activo AND f.estado = 'programada' AND f.fecha + f.hora > LOCALTIMESTAMP`;

// Se vende antes de estrenarse, o está en sus primeros siete días
const ETIQUETA = `CASE
  WHEN p.fecha_estreno > CURRENT_DATE AND EXISTS (SELECT 1 FROM funciones_cine f WHERE ${ON_SALE}) THEN 'preventa'
  WHEN CURRENT_DATE - p.fecha_estreno BETWEEN 0 AND 6 THEN 'estreno'
 END AS etiqueta`;
const SELECT = `SELECT p.*, ${ETIQUETA} FROM peliculas p WHERE p.activo = true`;

// Columnas que se escriben, en el orden de los parámetros
const values = (movie) => [
  movie.titulo,
  movie.sinopsis,
  movie.poster,
  movie.fechaEstreno,
  movie.estudio,
  movie.genero,
  movie.anio,
  movie.duracion,
  movie.rating,
  movie.director,
  movie.trailer,
  movie.duracionMinutos,
  movie.clasificacion
];

/** Con filtros de función, solo las películas que tienen alguna a la venta que los cumpla */
const findAll = ({ genero, anio, clasificacion, ...showtime }) => {
  const params = [];
  let filters = '';
  if (genero) filters += ` AND p.genero = $${params.push(genero)}`;
  if (anio) filters += ` AND p.anio = $${params.push(anio)}`;
  if (clasificacion) filters += ` AND p.clasificacion = $${params.push(clasificacion)}`;
  const wanted = showtimeFilters(showtime, params);
  if (wanted) filters += ` AND EXISTS (SELECT 1 FROM funciones_cine f WHERE ${ON_SALE}${wanted})`;
  return many(`${SELECT}${filters} ORDER BY p.fecha_creacion DESC`, params);
};

const findById = (id) => one(`${SELECT} AND p.id = $1`, [id]);

const search = (term) =>
  many(
    `${SELECT} AND (p.titulo ILIKE $1 OR p.director ILIKE $1 OR p.genero ILIKE $1) ORDER BY p.titulo`,
    [`%${term}%`]
  );

const genres = async () => {
  const { rows } = await query('SELECT DISTINCT genero FROM peliculas WHERE activo = true ORDER BY genero');
  return rows.map((row) => row.genero);
};

const create = (movie) =>
  one(
    `INSERT INTO peliculas (
        titulo, sinopsis, poster, fecha_estreno, estudio, genero, anio, duracion, rating, director, trailer,
        duracion_minutos, clasificacion, activo
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, true)
      RETURNING *`,
    values(movie)
  );

const update = (id, movie, db) =>
  one(
    `UPDATE peliculas
      SET titulo = $1, sinopsis = $2, poster = $3, fecha_estreno = $4,
          estudio = $5, genero = $6, anio = $7, duracion = $8,
          rating = $9, director = $10, trailer = $11, duracion_minutos = $12, clasificacion = $13,
          fecha_actualizacion = CURRENT_TIMESTAMP
      WHERE id = $14 AND activo = true
      RETURNING *`,
    [...values(movie), id],
    db
  );

/** La película no se borra: queda inactiva */
const remove = (id) =>
  one('UPDATE peliculas SET activo = false, fecha_actualizacion = CURRENT_TIMESTAMP WHERE id = $1 RETURNING *', [id]);

// ==================== RECOMENDACIONES ====================

const topRated = () =>
  many(`
  SELECT DISTINCT
    p.*,
    0 as total_compras,
    p.rating as recommendation_score
  FROM peliculas p
  WHERE p.activo = true
  AND p.rating >= 5.0
  ORDER BY p.rating DESC, p.anio DESC
  LIMIT 8
  `);

const purchasedBy = (userId) =>
  many(`
  SELECT DISTINCT
    p.id,
    p.titulo,
    p.genero,
    p.rating,
    p.anio,
    COUNT(*) as veces_comprada,
    MAX(o.fecha_creacion) as ultima_compra
  FROM peliculas p
  INNER JOIN funciones_cine fc ON p.id = fc.pelicula_id
  INNER JOIN orden_items_peliculas oip ON fc.id = oip.funcion_id
  INNER JOIN ordenes o ON oip.orden_id = o.id
  WHERE o.usuario_id = $1
  AND o.estado = 'completada'
  AND p.activo = true
  GROUP BY p.id, p.titulo, p.genero, p.rating, p.anio
  ORDER BY ultima_compra DESC, veces_comprada DESC
  `, [userId]);

const byGenres = (favoriteGenres, userId) =>
  many(`
  SELECT DISTINCT
    p.*,
    COUNT(oip.id) as popularidad,
    AVG(p.rating) as rating_promedio,
    (p.rating * 0.7 + COUNT(oip.id) * 0.3) as recommendation_score
  FROM peliculas p
  LEFT JOIN funciones_cine fc ON p.id = fc.pelicula_id
  LEFT JOIN orden_items_peliculas oip ON fc.id = oip.funcion_id
  LEFT JOIN ordenes o ON oip.orden_id = o.id AND o.estado = 'completada'
  WHERE p.genero = ANY($1)
  AND p.activo = true
  AND p.id NOT IN (
    SELECT DISTINCT fc2.pelicula_id
    FROM funciones_cine fc2
    INNER JOIN orden_items_peliculas oip2 ON fc2.id = oip2.funcion_id
    INNER JOIN ordenes o2 ON oip2.orden_id = o2.id
    WHERE o2.usuario_id = $2 AND o2.estado = 'completada'
  )
  GROUP BY p.id
  ORDER BY recommendation_score DESC
  LIMIT 4
  `, [favoriteGenres, userId]);

/** Las de los géneros elegidos; primero, las que tienen funciones por venir en el formato elegido. Sin géneros, solo esas */
const byPreferences = (genres, format) =>
  many(
    `SELECT p.*
       FROM peliculas p
       CROSS JOIN LATERAL (SELECT EXISTS (
         SELECT 1 FROM funciones_cine f
          WHERE f.pelicula_id = p.id AND f.formato = $2 AND f.estado = 'programada' AND f.fecha + f.hora > LOCALTIMESTAMP
       ) AS hay) formato
      WHERE p.activo = true AND (p.genero = ANY($1) OR (cardinality($1::text[]) = 0 AND formato.hay))
      ORDER BY formato.hay DESC, p.rating DESC NULLS LAST, p.id
      LIMIT 8`,
    [genres, format]
  );

const fromSimilarUsers = (movieIds, userId) =>
  many(`
  WITH usuarios_similares AS (
    SELECT
      o.usuario_id,
      COUNT(*) as peliculas_en_comun,
      COUNT(*) * 1.0 / (
        SELECT COUNT(DISTINCT fc3.pelicula_id)
        FROM funciones_cine fc3
        INNER JOIN orden_items_peliculas oip3 ON fc3.id = oip3.funcion_id
        INNER JOIN ordenes o3 ON oip3.orden_id = o3.id
        WHERE o3.usuario_id = o.usuario_id AND o3.estado = 'completada'
      ) as similarity_score
    FROM ordenes o
    INNER JOIN orden_items_peliculas oip ON o.id = oip.orden_id
    INNER JOIN funciones_cine fc ON oip.funcion_id = fc.id
    WHERE fc.pelicula_id = ANY($1)
    AND o.estado = 'completada'
    AND o.usuario_id != $2
    GROUP BY o.usuario_id
    HAVING COUNT(*) >= 2
    ORDER BY similarity_score DESC
    LIMIT 10
  )
  SELECT DISTINCT
    p.*,
    COUNT(oip.id) as popularidad_entre_similares,
    AVG(p.rating) as rating_promedio,
    (p.rating * 0.6 + COUNT(oip.id) * 0.4) as recommendation_score
  FROM peliculas p
  INNER JOIN funciones_cine fc ON p.id = fc.pelicula_id
  INNER JOIN orden_items_peliculas oip ON fc.id = oip.funcion_id
  INNER JOIN ordenes o ON oip.orden_id = o.id
  WHERE o.usuario_id IN (SELECT usuario_id FROM usuarios_similares)
  AND o.estado = 'completada'
  AND p.activo = true
  AND p.id NOT IN (
    SELECT DISTINCT fc2.pelicula_id
    FROM funciones_cine fc2
    INNER JOIN orden_items_peliculas oip2 ON fc2.id = oip2.funcion_id
    INNER JOIN ordenes o2 ON oip2.orden_id = o2.id
    WHERE o2.usuario_id = $2 AND o2.estado = 'completada'
  )
  GROUP BY p.id
  ORDER BY recommendation_score DESC
  LIMIT 3
  `, [movieIds, userId]);

const highRated = (userId) =>
  many(`
  SELECT DISTINCT
    p.*,
    COUNT(oip.id) as total_compras,
    (p.rating * 0.8 + COUNT(oip.id) * 0.2) as recommendation_score
  FROM peliculas p
  LEFT JOIN funciones_cine fc ON p.id = fc.pelicula_id
  LEFT JOIN orden_items_peliculas oip ON fc.id = oip.funcion_id
  LEFT JOIN ordenes o ON oip.orden_id = o.id AND o.estado = 'completada'
  WHERE p.rating >= 7.5
  AND p.activo = true
  AND p.id NOT IN (
    SELECT DISTINCT fc2.pelicula_id
    FROM funciones_cine fc2
    INNER JOIN orden_items_peliculas oip2 ON fc2.id = oip2.funcion_id
    INNER JOIN ordenes o2 ON oip2.orden_id = o2.id
    WHERE o2.usuario_id = $1 AND o2.estado = 'completada'
  )
  GROUP BY p.id
  ORDER BY recommendation_score DESC
  LIMIT 2
  `, [userId]);

const popular = () =>
  many(`
  SELECT DISTINCT
    p.*,
    COALESCE(COUNT(oip.id), 0) as total_compras,
    (p.rating * 0.6 + COALESCE(COUNT(oip.id), 0) * 0.4) as recommendation_score
  FROM peliculas p
  LEFT JOIN funciones_cine fc ON p.id = fc.pelicula_id
  LEFT JOIN orden_items_peliculas oip ON fc.id = oip.funcion_id
  LEFT JOIN ordenes o ON oip.orden_id = o.id AND o.estado = 'completada'
  WHERE p.activo = true
  AND p.rating >= 6.0
  GROUP BY p.id
  ORDER BY recommendation_score DESC
  LIMIT 8
  `);

module.exports = {
  findAll,
  findById,
  search,
  genres,
  create,
  update,
  remove,
  topRated,
  purchasedBy,
  byGenres,
  byPreferences,
  fromSimilarUsers,
  highRated,
  popular
};
