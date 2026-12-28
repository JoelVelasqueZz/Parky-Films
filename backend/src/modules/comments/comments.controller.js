const service = require('./comments.service');
const comments = require('./comments.repository');
const { asyncHandler } = require('../../shared/middleware/error-handler');

const pageOf = (query, defaultLimit) => {
  const page = parseInt(query.page) || 1;
  const limit = parseInt(query.limit) || defaultLimit;
  return { page, limit, offset: (page - 1) * limit };
};

const create = asyncHandler(async (req, res) => {
  res.status(201).json({ data: await service.create(req.user.id, req.body) });
});

const update = asyncHandler(async (req, res) => {
  res.json({ data: await service.update(req.params.id, req.user.id, req.body) });
});

const remove = asyncHandler(async (req, res) => {
  res.json({ data: await service.remove(req.params.id, req.user.id) });
});

const createReply = asyncHandler(async (req, res) => {
  const comentarioId = parseInt(req.params.comentario_id);
  res.status(201).json({ data: await service.reply(comentarioId, req.user, req.body.contenido) });
});

const getReplies = asyncHandler(async (req, res) => {
  const { page, limit, offset } = pageOf(req.query, 10);
  const data = await comments.findReplies(req.params.comentario_id, limit, offset);
  res.json({ data, pagination: { page, limit, total: data.length } });
});

const deleteReply = asyncHandler(async (req, res) => {
  res.json({ data: await service.removeReply(req.params.reply_id, req.user.id) });
});

const addReaction = asyncHandler(async (req, res) => {
  res.json({ data: await service.react(req.params.id, req.user, req.body.tipo) });
});

const getByMovie = asyncHandler(async (req, res) => {
  const { page, limit, offset } = pageOf(req.query, 20);
  const data = await service.getByMovie(req.params.pelicula_id, req.user?.id ?? null, limit, offset);
  res.json({ data, pagination: { page, limit, total: data.estadisticas.totalComentarios } });
});

const getMine = asyncHandler(async (req, res) => {
  const { page, limit, offset } = pageOf(req.query, 20);
  const data = await comments.findByUser(req.user.id, limit, offset);
  res.json({ data, pagination: { page, limit, total: data.length } });
});

const getFeedback = asyncHandler(async (req, res) => {
  const { page, limit, offset } = pageOf(req.query, 50);
  const data = await comments.findFeedback(req.user?.id ?? null, limit, offset);
  res.json({ data, pagination: { page, limit, total: data.length } });
});

module.exports = {
  create,
  update,
  remove,
  createReply,
  getReplies,
  deleteReply,
  addReaction,
  getByMovie,
  getMine,
  getFeedback
};
