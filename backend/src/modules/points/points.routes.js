const express = require('express');
const router = express.Router();
require('../../shared/middleware/validators').validarParametros(router);
const { query } = require('express-validator');
const controller = require('./points.controller');
const { authenticateToken } = require('../auth/auth.middleware');
const validation = require('../../shared/middleware/validation');
const { MAX_ENTERO } = require('../../shared/middleware/validators');

router.use(authenticateToken);

router.get('/', controller.getBalance);

router.get(
  '/history',
  [
    query('page').optional().isInt({ min: 1, max: MAX_ENTERO }).withMessage('Página debe ser un número mayor a 0'),
    query('limit').optional().isInt({ min: 1, max: 100 }).withMessage('Límite debe estar entre 1 y 100')
  ],
  validation,
  controller.getHistory
);

router.post('/welcome', controller.giveWelcomePoints);

router.get('/value/:puntos', controller.getValue);

module.exports = router;
