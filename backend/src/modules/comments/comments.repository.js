const { one, many } = require('../../shared/db');

const AUTHOR = 'u.nombre AS usuario_nombre, u.avatar AS usuario_avatar';

const countReactions = (tipo) =>
  `(SELECT COUNT(*) FROM comentarios_reacciones cr WHERE cr.comentario_id = c.id AND cr.tipo = '${tipo}')`;

const COUNTERS = `${countReactions('like')} AS total_likes, ${countReactions('dislike')} AS total_dislikes,
  (SELECT COUNT(*) FROM respuestas_comentarios r WHERE r.comentario_id = c.id) AS total_replies`;

/** La reacción de quien consulta; `$n` es su id, o null si no hay sesión */
const userReaction = (n) =>
  `(SELECT tipo FROM comentarios_reacciones cr WHERE cr.comentario_id = c.id AND cr.usuario_id = $${n}::int LIMIT 1) AS user_reaction`;

const insert = ({ userId, tipo, peliculaId, titulo, contenido, puntuacion }) =>
  one(
    `INSERT INTO comentarios (usuario_id, tipo, pelicula_id, titulo, contenido, puntuacion)
   VALUES ($1, $2, $3, $4, $5, $6)
   RETURNING *`,
    [userId, tipo, peliculaId, titulo, contenido, puntuacion]
  );

const findById = (id) =>
  one(
    `SELECT c.*, ${AUTHOR}, p.titulo AS pelicula_titulo
   FROM comentarios c
   JOIN usuarios u ON c.usuario_id = u.id
   LEFT JOIN peliculas p ON c.pelicula_id = p.id
   WHERE c.id = $1`,
    [id]
  );

const update = (id, userId, { titulo, contenido, puntuacion }) =>
  one(
    `UPDATE comentarios SET titulo = $1, contenido = $2, puntuacion = $3, fecha_actualizacion = CURRENT_TIMESTAMP
   WHERE id = $4 AND usuario_id = $5
   RETURNING *`,
    [titulo, contenido, puntuacion, id, userId]
  );

const remove = (id, userId) =>
  one('DELETE FROM comentarios WHERE id = $1 AND usuario_id = $2 RETURNING id', [id, userId]);

const hasReviewed = async (userId, peliculaId) =>
  Boolean(
    await one("SELECT 1 FROM comentarios WHERE usuario_id = $1 AND pelicula_id = $2 AND tipo = 'pelicula' LIMIT 1", [
      userId,
      peliculaId
    ])
  );

const movieExists = async (peliculaId) => Boolean(await one('SELECT 1 FROM peliculas WHERE id = $1', [peliculaId]));

/** Compró entradas de una función de esta película que ya empezó y no se canceló */
const hasAttended = async (userId, peliculaId) =>
  Boolean(
    await one(
      `SELECT 1 FROM ordenes o
         JOIN orden_items_peliculas i ON i.orden_id = o.id
         JOIN funciones_cine f ON f.id = i.funcion_id
        WHERE o.usuario_id = $1 AND o.estado = 'completada' AND f.pelicula_id = $2
          AND f.estado <> 'cancelada' AND f.fecha + f.hora <= LOCALTIMESTAMP
        LIMIT 1`,
      [userId, peliculaId]
    )
  );

const findByMovie = (peliculaId, userId, limit, offset) =>
  many(
    `SELECT c.*, ${AUTHOR}, p.titulo AS pelicula_titulo, p.poster AS pelicula_poster, ${COUNTERS}, ${userReaction(4)}
   FROM comentarios c
   LEFT JOIN usuarios u ON c.usuario_id = u.id
   LEFT JOIN peliculas p ON c.pelicula_id = p.id
   WHERE c.pelicula_id = $1 AND c.estado = 'activo'
   ORDER BY c.fecha_creacion DESC
   LIMIT $2 OFFSET $3`,
    [peliculaId, limit, offset, userId]
  );

const findByUser = (userId, limit, offset) =>
  many(
    `SELECT c.*, ${AUTHOR}, p.titulo AS pelicula_titulo, p.poster AS pelicula_poster, ${COUNTERS}, ${userReaction(1)}
   FROM comentarios c
   LEFT JOIN usuarios u ON c.usuario_id = u.id
   LEFT JOIN peliculas p ON c.pelicula_id = p.id
   WHERE c.usuario_id = $1 AND c.estado = 'activo'
   ORDER BY c.fecha_creacion DESC
   LIMIT $2 OFFSET $3`,
    [userId, limit, offset]
  );

/** Sugerencias y comentarios sobre el cine */
const findFeedback = (userId, limit, offset) =>
  many(
    `SELECT c.*, ${AUTHOR}, ${COUNTERS}, ${userReaction(3)}
   FROM comentarios c
   LEFT JOIN usuarios u ON c.usuario_id = u.id
   WHERE c.tipo IN ('sistema', 'sugerencia') AND c.estado = 'activo'
   ORDER BY c.fecha_creacion DESC
   LIMIT $1 OFFSET $2`,
    [limit, offset, userId]
  );

const countByUser = async (userId) =>
  (await one("SELECT COUNT(*) AS total FROM comentarios WHERE usuario_id = $1 AND estado = 'activo'", [userId])).total;

const countFeedback = async () =>
  (await one("SELECT COUNT(*) AS total FROM comentarios WHERE tipo IN ('sistema', 'sugerencia') AND estado = 'activo'")).total;

const findByStatus = (estado, limit, offset) =>
  many(
    `SELECT c.*, ${AUTHOR}, p.titulo AS pelicula_titulo
   FROM comentarios c
   LEFT JOIN usuarios u ON c.usuario_id = u.id
   LEFT JOIN peliculas p ON c.pelicula_id = p.id
   WHERE c.estado = $1
   ORDER BY c.fecha_creacion DESC, c.id DESC
   LIMIT $2 OFFSET $3`,
    [estado, limit, offset]
  );

const countByStatus = async (estado) =>
  (await one('SELECT COUNT(*) AS total FROM comentarios WHERE estado = $1', [estado])).total;

/** No toca la fecha de edición: el texto no cambió */
const setStatus = (id, estado) => one('UPDATE comentarios SET estado = $2 WHERE id = $1 RETURNING id, estado', [id, estado]);

/** Número de reseñas, nota media y cuántas hay de cada puntuación */
const movieStats = (peliculaId) =>
  one(
    `SELECT
     COUNT(*) AS total,
     COALESCE(ROUND(AVG(puntuacion), 1), 0) AS promedio,
     ${[5, 4, 3, 2, 1].map((n) => `COUNT(*) FILTER (WHERE puntuacion = ${n}) AS estrellas${n}`).join(', ')}
   FROM comentarios
   WHERE pelicula_id = $1 AND estado = 'activo' AND tipo = 'pelicula'`,
    [peliculaId]
  );

// ==================== RESPUESTAS ====================

const insertReply = async (comentarioId, userId, contenido) => {
  const { id } = await one(
    'INSERT INTO respuestas_comentarios (comentario_id, usuario_id, contenido) VALUES ($1, $2, $3) RETURNING id',
    [comentarioId, userId, contenido]
  );
  return one(
    `SELECT r.*, ${AUTHOR} FROM respuestas_comentarios r LEFT JOIN usuarios u ON r.usuario_id = u.id WHERE r.id = $1`,
    [id]
  );
};

/** Solo se ven las respuestas de comentarios activos */
const findReplies = (comentarioId, limit, offset) =>
  many(
    `SELECT r.*, ${AUTHOR}
   FROM respuestas_comentarios r
   LEFT JOIN usuarios u ON r.usuario_id = u.id
   JOIN comentarios c ON c.id = r.comentario_id AND c.estado = 'activo'
   WHERE r.comentario_id = $1
   ORDER BY r.fecha_creacion
   LIMIT $2 OFFSET $3`,
    [comentarioId, limit, offset]
  );

const removeReply = (id, userId) =>
  one('DELETE FROM respuestas_comentarios WHERE id = $1 AND usuario_id = $2 RETURNING id', [id, userId]);

// ==================== REACCIONES ====================

const countReplies = async (comentarioId) =>
  (
    await one(
      `SELECT COUNT(*) AS total FROM respuestas_comentarios r
       JOIN comentarios c ON c.id = r.comentario_id AND c.estado = 'activo'
       WHERE r.comentario_id = $1`,
      [comentarioId]
    )
  ).total;

const findReaction = (comentarioId, userId) =>
  one('SELECT tipo FROM comentarios_reacciones WHERE comentario_id = $1 AND usuario_id = $2', [comentarioId, userId]);

const insertReaction = (comentarioId, userId, tipo) =>
  one('INSERT INTO comentarios_reacciones (comentario_id, usuario_id, tipo) VALUES ($1, $2, $3) RETURNING *', [
    comentarioId,
    userId,
    tipo
  ]);

const changeReaction = (comentarioId, userId, tipo) =>
  one(
    `UPDATE comentarios_reacciones SET tipo = $3, fecha_creacion = CURRENT_TIMESTAMP
   WHERE comentario_id = $1 AND usuario_id = $2
   RETURNING *`,
    [comentarioId, userId, tipo]
  );

const removeReaction = (comentarioId, userId) =>
  one('DELETE FROM comentarios_reacciones WHERE comentario_id = $1 AND usuario_id = $2 RETURNING *', [
    comentarioId,
    userId
  ]);

const reactionStats = (comentarioId) =>
  one(
    `SELECT
     COUNT(*) FILTER (WHERE tipo = 'like') AS total_likes,
     COUNT(*) FILTER (WHERE tipo = 'dislike') AS total_dislikes,
     COUNT(*) AS total_reactions
   FROM comentarios_reacciones
   WHERE comentario_id = $1`,
    [comentarioId]
  );

module.exports = {
  insert,
  findById,
  update,
  remove,
  hasReviewed,
  hasAttended,
  movieExists,
  findByMovie,
  findByUser,
  countByUser,
  findFeedback,
  countFeedback,
  findByStatus,
  countByStatus,
  setStatus,
  movieStats,
  insertReply,
  findReplies,
  countReplies,
  removeReply,
  findReaction,
  insertReaction,
  changeReaction,
  removeReaction,
  reactionStats
};
