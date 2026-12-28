const express = require('express');
const router = express.Router();
require('../../shared/middleware/validators').validarParametros(router);
const { authenticateToken, identifyUser, requireAdmin } = require('../auth/auth.middleware');
const { validarNuevaFuncion, validarCambioDeFuncion } = require('./showtimes.validation');
const controller = require('./showtimes.controller');

router.get('/', identifyUser, controller.listShowtimes);
router.get('/movie/:peliculaId', identifyUser, controller.listShowtimes);
router.get('/date/:fecha', identifyUser, controller.listShowtimes);
router.get('/:funcionId', controller.getShowtimeById);
router.get('/:funcionId/seats', identifyUser, controller.getSeats);
router.post('/', authenticateToken, requireAdmin, validarNuevaFuncion, controller.createShowtime);
router.put('/:funcionId', authenticateToken, requireAdmin, validarCambioDeFuncion, controller.updateShowtime);
router.delete('/:funcionId', authenticateToken, requireAdmin, controller.deleteShowtime);

module.exports = router;
