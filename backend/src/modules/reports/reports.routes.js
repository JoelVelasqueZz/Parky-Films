const express = require('express');
const router = express.Router();
const controller = require('./reports.controller');
const { authenticateToken, requireAdmin } = require('../auth/auth.middleware');
const { asyncHandler } = require('../../shared/middleware/error-handler');
const validation = require('../../shared/middleware/validation');
const { query } = require('express-validator');
const { esFecha } = require('../../shared/middleware/validators');

router.use(authenticateToken, requireAdmin);

router.get(
  '/ocupacion',
  query('fechaInicio').optional({ checkFalsy: true }).custom(esFecha).withMessage('La fecha inicial no es válida'),
  query('fechaFin').optional({ checkFalsy: true }).custom(esFecha).withMessage('La fecha final no es válida'),
  validation,
  asyncHandler(controller.getOccupancy)
);
router.get('/ventas', asyncHandler(controller.getSales)); // ?fechaInicio&fechaFin
router.get('/peliculas', asyncHandler(controller.getMovies)); // ?limit
router.get('/bar', asyncHandler(controller.getBar)); // ?limit
router.get('/usuarios', asyncHandler(controller.getUsers)); // ?limit
router.get('/combinado', asyncHandler(controller.getCombined));
router.get('/ejecutivo', asyncHandler(controller.getExecutive));

module.exports = router;
