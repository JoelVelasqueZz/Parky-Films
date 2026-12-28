const movies = require('./movies.repository');
const { recommendationsFor } = require('./recommendations.service');
const { asyncHandler } = require('../../shared/middleware/error-handler');
const { badRequest, notFound, onDuplicate } = require('../../shared/errors');

const found = (movie) => {
  if (!movie) throw notFound('Película no encontrada');
  return movie;
};

const getAllMovies = asyncHandler(async (req, res) => {
  const { genero, anio, search } = req.query;
  res.json({ data: search ? await movies.search(search) : await movies.findAll({ genero, anio }) });
});

const getMovieById = asyncHandler(async (req, res) => {
  res.json({ data: found(await movies.findById(req.params.id)) });
});

const searchMovies = asyncHandler(async (req, res) => {
  const term = req.query.q?.trim();
  if (!term) throw badRequest('Término de búsqueda requerido');
  res.json({ data: await movies.search(term) });
});

const getGenres = asyncHandler(async (req, res) => {
  res.json({ data: await movies.genres() });
});

const getRecommendations = asyncHandler(async (req, res) => {
  res.json({ data: await recommendationsFor(req.user.id) });
});

const createMovie = asyncHandler(async (req, res) => {
  const movie = await movies.create(req.body).catch(onDuplicate('Ya existe una película con ese título'));
  res.status(201).json({ data: movie });
});

const updateMovie = asyncHandler(async (req, res) => {
  res.json({ data: found(await movies.update(req.params.id, req.body)) });
});

const deleteMovie = asyncHandler(async (req, res) => {
  res.json({ data: found(await movies.remove(req.params.id)) });
});

module.exports = {
  getAllMovies,
  getMovieById,
  searchMovies,
  getGenres,
  getRecommendations,
  createMovie,
  updateMovie,
  deleteMovie
};
