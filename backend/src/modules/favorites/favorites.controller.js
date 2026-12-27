const favorites = require('./favorites.repository');
const movies = require('../movies/movies.repository');
const { asyncHandler } = require('../../shared/middleware/error-handler');
const { notFound, conflict } = require('../../shared/errors');

const getFavorites = asyncHandler(async (req, res) => {
  res.json({ data: await favorites.listByUser(req.user.id) });
});

const getFavoritesOfUser = asyncHandler(async (req, res) => {
  res.json({ data: await favorites.listByUser(req.params.userId) });
});

const checkFavorite = asyncHandler(async (req, res) => {
  const { peliculaId } = req.params;
  const favorite = await favorites.find(req.user.id, peliculaId);
  res.json({ data: { isFavorite: Boolean(favorite), peliculaId: Number(peliculaId) } });
});

const addFavorite = asyncHandler(async (req, res) => {
  const { peliculaId } = req.body;
  if (!(await movies.findById(peliculaId))) throw notFound('Película no encontrada');
  if (await favorites.find(req.user.id, peliculaId)) throw conflict('La película ya está en favoritas');
  res.status(201).json({ data: await favorites.add(req.user.id, peliculaId) });
});

const removeFavorite = asyncHandler(async (req, res) => {
  const removed = await favorites.remove(req.user.id, req.params.peliculaId);
  if (!removed) throw notFound('La película no está en favoritas');
  res.json({ data: removed });
});

const clearFavorites = asyncHandler(async (req, res) => {
  res.json({ data: { deletedCount: await favorites.removeAll(req.user.id) } });
});

module.exports = { getFavorites, getFavoritesOfUser, checkFavorite, addFavorite, removeFavorite, clearFavorites };
