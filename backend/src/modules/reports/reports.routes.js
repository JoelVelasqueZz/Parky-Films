const express = require('express');
const router = express.Router();
const controller = require('./reports.controller');
const { authenticateToken, requireAdmin } = require('../auth/auth.middleware');
const { asyncHandler } = require('../../shared/middleware/error-handler');

router.use(authenticateToken, requireAdmin);

router.get('/ventas', asyncHandler(controller.getSales)); // ?fechaInicio&fechaFin
router.get('/peliculas', asyncHandler(controller.getMovies)); // ?limit
router.get('/bar', asyncHandler(controller.getBar)); // ?limit
router.get('/usuarios', asyncHandler(controller.getUsers)); // ?limit
router.get('/combinado', asyncHandler(controller.getCombined));
router.get('/ejecutivo', asyncHandler(controller.getExecutive));

module.exports = router;
