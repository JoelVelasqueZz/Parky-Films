const express = require('express');
const router = express.Router();
const controller = require('./auth.controller');
const passwordReset = require('./password-reset.controller');
const oauth = require('./oauth.controller');
const { authenticateToken } = require('./auth.middleware');
const limites = require('../../shared/middleware/limits');
const { asyncHandler } = require('../../shared/middleware/error-handler');

router.post('/register', limites.registro, asyncHandler(controller.register));
router.post('/login', limites.loginPorEquipo, limites.loginPorCorreo, asyncHandler(controller.login));

// Recuperación de contraseña
router.post(
  '/forgot-password',
  limites.recuperacionPorEquipo,
  limites.recuperacionPorCorreo,
  passwordReset.requestPasswordReset
);
router.get('/validate-reset-token/:token', limites.enlace, asyncHandler(passwordReset.validateResetToken));
router.post('/reset-password', limites.enlace, asyncHandler(passwordReset.resetPassword));

// Acceso con Google: ir, volver y entregar la sesión a la app una sola vez
router.get('/providers', oauth.providers);
router.get('/google', oauth.iniciarGoogle);
router.get('/google/callback', oauth.volverDeGoogle);
router.post('/oauth/complete', asyncHandler(oauth.completarGoogle));

// Acceso con Google desde la app Android
router.post('/google/nonce', limites.googleNonce, asyncHandler(controller.googleNonce));
router.post('/google/token', limites.googleToken, asyncHandler(controller.googleToken));

// Con sesión iniciada
router.get('/verify', authenticateToken, controller.verifyToken);
router.post('/logout', authenticateToken, asyncHandler(controller.logout));
router.put('/change-password', authenticateToken, limites.cambioDeContrasena, asyncHandler(controller.changePassword));

module.exports = router;
