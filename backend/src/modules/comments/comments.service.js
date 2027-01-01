const comments = require('./comments.repository');
const { badRequest, forbidden, notFound } = require('../../shared/errors');

const commentNotFound = () => notFound('Comentario no encontrado', 'COMMENT_NOT_FOUND');

const requireRating = (puntuacion) => {
  if (!puntuacion || puntuacion < 1 || puntuacion > 5) {
    throw badRequest('Las reseñas de películas requieren puntuación entre 1 y 5 estrellas', 'RATING_REQUIRED');
  }
};

/** Un comentario oculto solo lo ven su autor y un administrador */
const findVisible = async (id, user) => {
  const comment = await comments.findById(id);
  const visible = comment && (comment.estado === 'activo' || comment.usuarioId === user.id || user.role === 'admin');
  if (!visible) throw commentNotFound();
  return comment;
};

const create = async (userId, { tipo, peliculaId, titulo, contenido, puntuacion }) => {
  const isReview = tipo === 'pelicula';
  if (isReview) {
    requireRating(puntuacion);
    if (await comments.hasReviewed(userId, peliculaId)) {
      throw badRequest('Ya has comentado esta película. Puedes editar tu comentario existente.', 'ALREADY_REVIEWED');
    }
    if (!(await comments.movieExists(peliculaId))) throw notFound('Película no encontrada', 'MOVIE_NOT_FOUND');
    if (!(await comments.hasAttended(userId, peliculaId))) {
      throw forbidden('Solo puede reseñar quien compró entradas de esta película y ya fue a verla', 'REVIEW_NOT_ALLOWED');
    }
  }

  return comments
    .insert({
      userId,
      tipo,
      peliculaId: isReview ? peliculaId : null,
      titulo,
      contenido,
      puntuacion: isReview ? puntuacion : null
    })
    .catch((error) => {
      throw error.code === '23503' ? notFound('Película no encontrada', 'MOVIE_NOT_FOUND') : error;
    });
};

const update = async (id, userId, { titulo, contenido, puntuacion }) => {
  const comment = await comments.findById(id);
  if (!comment) throw commentNotFound();
  if (comment.usuarioId !== userId) throw forbidden('No tienes permisos para editar este comentario');

  const isReview = comment.tipo === 'pelicula';
  if (isReview) requireRating(puntuacion);

  const updated = await comments.update(id, userId, { titulo, contenido, puntuacion: isReview ? puntuacion : null });
  if (!updated) throw commentNotFound();
  return updated;
};

const remove = async (id, userId) => {
  const removed = await comments.remove(id, userId);
  if (!removed) throw notFound('Comentario no encontrado o no tienes permisos para eliminarlo', 'COMMENT_NOT_FOUND');
  return removed;
};

/** Ocultar no borra: el autor conserva su texto y se puede volver a mostrar */
const setStatus = async (id, estado) => {
  const updated = await comments.setStatus(id, estado);
  if (!updated) throw commentNotFound();
  return updated;
};

const reply = async (comentarioId, user, contenido) => {
  await findVisible(comentarioId, user);
  return comments.insertReply(comentarioId, user.id, contenido);
};

const removeReply = async (id, userId) => {
  const removed = await comments.removeReply(id, userId);
  if (!removed) throw notFound('Respuesta no encontrada o no tienes permisos para eliminarla', 'REPLY_NOT_FOUND');
  return removed;
};

/** Repetir la misma reacción la quita; la contraria la cambia */
const react = async (comentarioId, user, tipo) => {
  await findVisible(comentarioId, user);

  const current = await comments.findReaction(comentarioId, user.id);
  let action = 'created';
  if (current) action = current.tipo === tipo ? 'removed' : 'updated';

  const save = { created: comments.insertReaction, updated: comments.changeReaction, removed: comments.removeReaction };
  const reaction = await save[action](comentarioId, user.id, tipo);
  return { action, reaction, stats: await comments.reactionStats(comentarioId) };
};

/** Si quien mira puede reseñar: `puede`, `hecha` o `sin_ver`. Sin sesión, `null` */
const reviewPermission = async (userId, peliculaId) => {
  if (!userId) return null;
  if (await comments.hasReviewed(userId, peliculaId)) return 'hecha';
  return (await comments.hasAttended(userId, peliculaId)) ? 'puede' : 'sin_ver';
};

const getByMovie = async (peliculaId, userId, limit, offset) => {
  const [list, stats, permission] = await Promise.all([
    comments.findByMovie(peliculaId, userId, limit, offset),
    comments.movieStats(peliculaId),
    reviewPermission(userId, peliculaId)
  ]);
  return {
    permisoResena: permission,
    comentarios: list,
    estadisticas: {
      peliculaId: parseInt(peliculaId),
      totalComentarios: stats.total,
      puntuacionPromedio: stats.promedio,
      distribucionPuntuaciones: {
        estrellas5: stats.estrellas5,
        estrellas4: stats.estrellas4,
        estrellas3: stats.estrellas3,
        estrellas2: stats.estrellas2,
        estrellas1: stats.estrellas1
      }
    }
  };
};

module.exports = { create, update, remove, setStatus, reply, removeReply, react, getByMovie };
