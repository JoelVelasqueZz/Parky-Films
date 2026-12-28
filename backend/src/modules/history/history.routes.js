const express = require('express');
const router = express.Router();
require('../../shared/middleware/validators').validarParametros(router);
const { authenticateToken, requireAdmin } = require('../auth/auth.middleware');
const { campo, esEntero } = require('../../shared/middleware/validators');
const validation = require('../../shared/middleware/validation');
const controller = require('./history.controller');

const validarActividad = [
  campo('peliculaId', (v) => esEntero(v), 'ID de película inválido'),
  campo('tipoAccion', (v) => v === undefined || ['vista', 'comprada'].includes(v), 'Tipo de acción inválido. Debe ser "vista" o "comprada"'),
  validation
];

router.use(authenticateToken);

router.get('/stats', controller.getStats);
router.delete('/clear', controller.clearHistory);
router.get('/:userId', requireAdmin, controller.getHistoryOfUser);
router.get('/', controller.getHistory);
router.post('/', validarActividad, controller.addToHistory);

module.exports = router;
