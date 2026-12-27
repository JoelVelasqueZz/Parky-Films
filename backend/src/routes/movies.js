// routes/movies.js - ORDEN CORREGIDO
const express = require('express');
const router = express.Router();
require('../middleware/validadores').validarParametros(router);
const Movie = require('../models/Movie');
const { authenticateToken } = require('../middleware/auth');
const { requireAdmin } = require('../middleware/admin');
const { campo, esEntero, esDecimal, esTexto, esFechaHora } = require('../middleware/validadores');
const validation = require('../middleware/validation');
const recommendationsController = require('../controllers/movies/recommendationsController');
const {
  getAllMovies,
  getMovieById,
  createMovie,
  updateMovie,
  deleteMovie,
  getGenres,
  getPopularMovies,
  getMovieStats,
  searchMovies
} = require('../controllers/movies/movieController');

// Los largos son los de cada columna
const validarPelicula = [
  campo('titulo', (v) => esTexto(v, 255), 'El título es obligatorio (máximo 255 caracteres)'),
  campo('sinopsis', (v) => esTexto(v, 5000), 'La sinopsis es obligatoria (máximo 5000 caracteres)'),
  campo('director', (v) => esTexto(v, 255), 'El director es obligatorio (máximo 255 caracteres)'),
  campo('genero', (v) => esTexto(v, 100), 'El género es obligatorio (máximo 100 caracteres)'),
  campo('anio', (v) => esEntero(v, 1888, 2100), 'El año debe estar entre 1888 y 2100'),
  campo('fecha_estreno', esFechaHora, 'La fecha de estreno no es válida'),
  campo('rating', (v) => esDecimal(v, 0, 10), 'El rating debe estar entre 0 y 10', { opcional: true }),
  campo('poster', (v) => esTexto(v, 500, 0), 'El póster no puede exceder 500 caracteres', { opcional: true }),
  campo('estudio', (v) => esTexto(v, 500, 0), 'El estudio no puede exceder 500 caracteres', { opcional: true }),
  campo('duracion', (v) => esTexto(v, 50, 0), 'La duración no puede exceder 50 caracteres', { opcional: true }),
  campo('trailer', (v) => esTexto(v, 255, 0), 'El tráiler no puede exceder 255 caracteres', { opcional: true }),
  validation
];

// ✅ RUTAS ESPECÍFICAS PRIMERO (antes de /:id)

// GET /api/movies/search?q=termino - Buscar películas
router.get('/search', searchMovies);

// GET /api/movies/genres - Obtener todos los géneros disponibles
router.get('/genres', getGenres);

// GET /api/movies/popular - Obtener películas más populares
router.get('/popular', getPopularMovies);

// 🎯 NUEVA: GET /api/movies/recommendations - Obtener recomendaciones (DEBE IR ANTES DE /:id)
router.get('/recommendations', authenticateToken, recommendationsController.getUserRecommendations);

// ✅ RUTAS GENERALES DESPUÉS

// GET /api/movies - Obtener todas las películas (con filtros opcionales)
router.get('/', getAllMovies);

// GET /api/movies/:id - Obtener película por ID
router.get('/:id', getMovieById);

// GET /api/movies/:id/stats - Obtener estadísticas de una película
router.get('/:id/stats', getMovieStats);

// Rutas para administradores

// POST /api/movies - Crear nueva película
router.post('/', authenticateToken, requireAdmin, validarPelicula, createMovie);

// PUT /api/movies/:id - Actualizar película
router.put('/:id', authenticateToken, requireAdmin, validarPelicula, updateMovie);

// DELETE /api/movies/:id - Eliminar película (soft delete)
router.delete('/:id', authenticateToken, requireAdmin, deleteMovie);

module.exports = router;