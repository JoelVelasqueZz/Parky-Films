const express = require('express');
const router = express.Router();
require('../../shared/middleware/validators').validarParametros(router);
const { authenticateToken, requireAdmin } = require('../../middleware/auth');
const { validarNuevoEstreno, validarCambioDeEstreno } = require('./coming-soon.validation');
const controller = require('./coming-soon.controller');

router.get('/search', controller.searchComingSoon);
router.get('/', controller.getAllComingSoon);
router.get('/:id', controller.getComingSoonById);
router.post('/', authenticateToken, requireAdmin, validarNuevoEstreno, controller.createComingSoon);
router.put('/:id', authenticateToken, requireAdmin, validarCambioDeEstreno, controller.updateComingSoon);
router.delete('/:id', authenticateToken, requireAdmin, controller.deleteComingSoon);

module.exports = router;
