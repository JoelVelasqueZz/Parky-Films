const history = require('./history.repository');
const movies = require('../movies/movies.repository');
const { asyncHandler } = require('../../shared/middleware/error-handler');
const { notFound, conflict, onDuplicate } = require('../../shared/errors');

const page = async (userId, filters, { limit = 50, offset = 0 }) => {
  const [data, total] = await Promise.all([
    history.list(userId, filters, Number(limit), Number(offset)),
    history.count(userId, filters)
  ]);
  return { data, pagination: { total, limit: Number(limit), offset: Number(offset), hasMore: Number(offset) + data.length < total } };
};

const getHistory = asyncHandler(async (req, res) => {
  res.json(await page(req.user.id, req.query, req.query));
});

const getHistoryOfUser = asyncHandler(async (req, res) => {
  res.json(await page(req.params.userId, {}, req.query));
});

const addToHistory = asyncHandler(async (req, res) => {
  const { peliculaId, tipoAccion = 'vista' } = req.body;
  const movie = await movies.findById(peliculaId);
  if (!movie) throw notFound('Película no encontrada');

  if (await history.findRecent(req.user.id, peliculaId, tipoAccion)) {
    throw conflict('Actividad registrada recientemente', 'DUPLICATE_ACTIVITY');
  }

  const activity = await history
    .add(req.user.id, peliculaId, tipoAccion)
    .catch(onDuplicate('Esta actividad ya fue registrada recientemente'));
  res.status(201).json({
    data: { id: activity.id, peliculaId, titulo: movie.titulo, tipoAccion, fechaVista: activity.fechaVista }
  });
});

const clearHistory = asyncHandler(async (req, res) => {
  res.json({ data: { deletedCount: await history.removeAll(req.user.id) } });
});

const getStats = asyncHandler(async (req, res) => {
  const { id } = req.user;
  const [totals, topGenre, lastDays] = await Promise.all([history.totals(id), history.topGenre(id), history.activityByDay(id)]);
  res.json({ data: { ...totals, generoMasVisto: topGenre?.genero || 'Ninguno', actividadUltimos7Dias: lastDays } });
});

module.exports = { getHistory, getHistoryOfUser, addToHistory, clearHistory, getStats };
