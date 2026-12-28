const express = require('express');
const router = express.Router();
const controller = require('./users.controller');
const { userRules, statusRules } = require('./users.validation');
const { authenticateToken, requireAdmin, requireAdminOrSelf } = require('../auth/auth.middleware');
const limites = require('../../shared/middleware/limits');
const { asyncHandler } = require('../../shared/middleware/error-handler');
require('../../shared/middleware/validators').validarParametros(router);

// Quien use una sesión ajena no puede probar contraseñas por aquí: comparte el límite con el cambio de contraseña
const limitarPassword = (req, res, next) =>
  req.body.passwordActual ? limites.cambioDeContrasena(req, res, next) : next();

router.use(authenticateToken);

router.get('/', requireAdmin, asyncHandler(controller.getAllUsers));
router.put('/:id', requireAdminOrSelf, userRules, limitarPassword, asyncHandler(controller.updateUser));
router.patch('/:id/status', requireAdmin, statusRules, asyncHandler(controller.setUserStatus));

module.exports = router;
