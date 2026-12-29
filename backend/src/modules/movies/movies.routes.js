const express = require('express');
const router = express.Router();
require('../../shared/middleware/validators').validarParametros(router);
const { authenticateToken, requireAdmin } = require('../auth/auth.middleware');
const { validarPelicula } = require('./movies.validation');
const { validarFiltros } = require('../showtimes/showtimes.filters');
const controller = require('./movies.controller');

router.get('/search', controller.searchMovies);
router.get('/genres', controller.getGenres);
router.get('/recommendations', authenticateToken, controller.getRecommendations);
router.get('/', validarFiltros, controller.getAllMovies);
router.get('/:id', controller.getMovieById);
router.post('/', authenticateToken, requireAdmin, validarPelicula, controller.createMovie);
router.put('/:id', authenticateToken, requireAdmin, validarPelicula, controller.updateMovie);
router.delete('/:id', authenticateToken, requireAdmin, controller.deleteMovie);

module.exports = router;
