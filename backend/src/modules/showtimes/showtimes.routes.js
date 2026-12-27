const express = require('express');
const router = express.Router();
require('../../shared/middleware/validators').validarParametros(router);
const { authenticateToken, requireAdmin } = require('../auth/auth.middleware');
const { validarNuevaFuncion, validarCambioDeFuncion } = require('./showtimes.validation');
const controller = require('./showtimes.controller');

router.get('/', controller.getAllShowtimes);
router.get('/movie/:peliculaId', controller.getShowtimesByMovie);
router.get('/date/:fecha', controller.getShowtimesByDate);
router.get('/:funcionId', controller.getShowtimeById);
router.get('/:funcionId/seats', controller.getSeats);
router.post('/', authenticateToken, requireAdmin, validarNuevaFuncion, controller.createShowtime);
router.put('/:funcionId', authenticateToken, requireAdmin, validarCambioDeFuncion, controller.updateShowtime);
router.delete('/:funcionId', authenticateToken, requireAdmin, controller.deleteShowtime);

module.exports = router;
