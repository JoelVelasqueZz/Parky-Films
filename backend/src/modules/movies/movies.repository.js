const { query, one, many } = require('../../shared/db');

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
  movie.trailer
];

const findAll = ({ genero, anio }) => {
  const params = [];
  let filters = '';
  if (genero) filters += ` AND genero = $${params.push(genero)}`;
  if (anio) filters += ` AND anio = $${params.push(anio)}`;
  return many(`SELECT * FROM peliculas WHERE activo = true${filters} ORDER BY fecha_creacion DESC`, params);
};

const findById = (id) => one('SELECT * FROM peliculas WHERE id = $1 AND activo = true', [id]);

const search = (term) =>
  many(
    `SELECT * FROM peliculas
      WHERE activo = true AND (titulo ILIKE $1 OR director ILIKE $1 OR genero ILIKE $1)
      ORDER BY titulo`,
    [`%${term}%`]
  );

const genres = async () => {
  const { rows } = await query('SELECT DISTINCT genero FROM peliculas WHERE activo = true ORDER BY genero');
  return rows.map((row) => row.genero);
};

const create = (movie) =>
  one(
    `INSERT INTO peliculas (
        titulo, sinopsis, poster, fecha_estreno, estudio, genero, anio, duracion, rating, director, trailer, activo
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, true)
      RETURNING *`,
    values(movie)
  );

const update = (id, movie) =>
  one(
    `UPDATE peliculas
      SET titulo = $1, sinopsis = $2, poster = $3, fecha_estreno = $4,
          estudio = $5, genero = $6, anio = $7, duracion = $8,
          rating = $9, director = $10, trailer = $11,
          fecha_actualizacion = CURRENT_TIMESTAMP
      WHERE id = $12 AND activo = true
      RETURNING *`,
    [...values(movie), id]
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
  fromSimilarUsers,
  highRated,
  popular
};
