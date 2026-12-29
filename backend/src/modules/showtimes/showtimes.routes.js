const express = require('express');
const router = express.Router();
require('../../shared/middleware/validators').validarParametros(router);
const { authenticateToken, identifyUser, requireAdmin } = require('../auth/auth.middleware');
const { validarNuevaFuncion, validarCambioDeFuncion, validarCancelacion, validarReprogramacion } = require('./showtimes.validation');
const { validarFiltros } = require('./showtimes.filters');
const controller = require('./showtimes.controller');

router.get('/', identifyUser, validarFiltros, controller.listShowtimes);
router.get('/movie/:peliculaId', identifyUser, validarFiltros, controller.listShowtimes);
router.get('/date/:fecha', identifyUser, validarFiltros, controller.listShowtimes);
router.get('/catalog', controller.getCatalog);
router.get('/price', authenticateToken, requireAdmin, validarFiltros, controller.getPrice);
router.get('/:funcionId', controller.getShowtimeById);
router.get('/:funcionId/seats', identifyUser, controller.getSeats);
router.post('/', authenticateToken, requireAdmin, validarNuevaFuncion, controller.createShowtime);
router.put('/:funcionId', authenticateToken, requireAdmin, validarCambioDeFuncion, controller.updateShowtime);
router.delete('/:funcionId', authenticateToken, requireAdmin, controller.deleteShowtime);
router.post('/:funcionId/cancel', authenticateToken, requireAdmin, validarCancelacion, controller.cancelShowtime);
router.post('/:funcionId/reschedule', authenticateToken, requireAdmin, validarReprogramacion, controller.rescheduleShowtime);

module.exports = router;
