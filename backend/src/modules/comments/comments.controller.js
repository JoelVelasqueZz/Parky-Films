const service = require('./comments.service');
const comments = require('./comments.repository');
const { asyncHandler } = require('../../shared/middleware/error-handler');

const pageOf = (query, defaultLimit) => {
  const page = parseInt(query.page) || 1;
  const limit = parseInt(query.limit) || defaultLimit;
  return { page, limit, offset: (page - 1) * limit };
};

const pagination = ({ page, limit }, total) => ({ page, limit, total, totalPages: Math.ceil(total / limit) });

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
  const { comentario_id: id } = req.params;
  const page = pageOf(req.query, 10);
  const [data, total] = await Promise.all([comments.findReplies(id, page.limit, page.offset), comments.countReplies(id)]);
  res.json({ data, pagination: pagination(page, total) });
});

const deleteReply = asyncHandler(async (req, res) => {
  res.json({ data: await service.removeReply(req.params.reply_id, req.user.id) });
});

const addReaction = asyncHandler(async (req, res) => {
  res.json({ data: await service.react(req.params.id, req.user, req.body.tipo) });
});

const getByMovie = asyncHandler(async (req, res) => {
  const page = pageOf(req.query, 20);
  const data = await service.getByMovie(req.params.pelicula_id, req.user?.id ?? null, page.limit, page.offset);
  res.json({ data, pagination: pagination(page, data.estadisticas.totalComentarios) });
});

const getMine = asyncHandler(async (req, res) => {
  const page = pageOf(req.query, 20);
  const [data, total] = await Promise.all([
    comments.findByUser(req.user.id, page.limit, page.offset),
    comments.countByUser(req.user.id)
  ]);
  res.json({ data, pagination: pagination(page, total) });
});

const getFeedback = asyncHandler(async (req, res) => {
  const page = pageOf(req.query, 50);
  const [data, total] = await Promise.all([
    comments.findFeedback(req.user?.id ?? null, page.limit, page.offset),
    comments.countFeedback()
  ]);
  res.json({ data, pagination: pagination(page, total) });
});

/** Lo publicado y lo oculto, para el panel */
const getForAdmin = asyncHandler(async (req, res) => {
  const page = pageOf(req.query, 20);
  const estado = req.query.estado === 'oculto' ? 'oculto' : 'activo';
  const [data, total] = await Promise.all([
    comments.findByStatus(estado, page.limit, page.offset),
    comments.countByStatus(estado)
  ]);
  res.json({ data, pagination: pagination(page, total) });
});

const setStatus = asyncHandler(async (req, res) => {
  res.json({ data: await service.setStatus(req.params.id, req.body.estado) });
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
  getFeedback,
  getForAdmin,
  setStatus
};
