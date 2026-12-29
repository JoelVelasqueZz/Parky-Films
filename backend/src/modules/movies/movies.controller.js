const movies = require('./movies.repository');
const showtimes = require('../showtimes/showtimes.repository');
const { recommendationsFor } = require('./recommendations.service');
const { asyncHandler } = require('../../shared/middleware/error-handler');
const { badRequest, notFound, conflict, onDuplicate } = require('../../shared/errors');

const found = (movie) => {
  if (!movie) throw notFound('Película no encontrada');
  return movie;
};

const getAllMovies = asyncHandler(async (req, res) => {
  const { genero, anio, search, fecha, formato, idioma, clasificacion, horario } = req.query;
  const filters = { genero, anio, fecha, formato, idioma, clasificacion, horario };
  res.json({ data: search ? await movies.search(search) : await movies.findAll(filters) });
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
  const current = found(await movies.findById(req.params.id));
  // Un formulario anterior no envía estos dos: no se borran por eso
  const keep = (field) => (req.body[field] === undefined ? current[field] : req.body[field]);
  const changes = { ...req.body, duracionMinutos: keep('duracionMinutos'), clasificacion: keep('clasificacion') };
  res.json({ data: found(await movies.update(req.params.id, changes)) });
});

const deleteMovie = asyncHandler(async (req, res) => {
  if (await showtimes.hasUpcomingSales(req.params.id)) {
    throw conflict('Tiene funciones por venir con entradas vendidas: cancélalas primero', 'HAS_SALES');
  }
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
