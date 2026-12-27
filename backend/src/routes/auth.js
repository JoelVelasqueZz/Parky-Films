const express = require('express');
const router = express.Router();
const { authenticateToken } = require('../middleware/auth');
const limites = require('../shared/middleware/limits');
const {
  register,
  login,
  verifyToken,
  logout,
  changePassword
} = require('../controllers/auth/authController');

//  IMPORTAR CONTROLADORES DE RECUPERACIÓN DE CONTRASEÑA
const {
  requestPasswordReset,
  validateResetToken,
  resetPassword
} = require('../controllers/auth/passwordResetController');

//  IMPORTAR CONTROLADOR DE OAUTH
const { providers, iniciarGoogle, volverDeGoogle, completarGoogle } = require('../controllers/auth/oauthController');

// ==================== RUTAS PÚBLICAS ====================

// POST /api/auth/register - Registrar nuevo usuario
router.post('/register', limites.registro, register);

// POST /api/auth/login - Iniciar sesión
router.post('/login', limites.loginPorEquipo, limites.loginPorCorreo, login);

//  RUTAS DE RECUPERACIÓN DE CONTRASEÑA (PÚBLICAS)
// POST /api/auth/forgot-password - Solicitar recuperación de contraseña
router.post('/forgot-password', limites.recuperacionPorEquipo, limites.recuperacionPorCorreo, requestPasswordReset);

// GET /api/auth/validate-reset-token/:token - Validar token de recuperación
router.get('/validate-reset-token/:token', limites.enlace, validateResetToken);

// POST /api/auth/reset-password - Restablecer contraseña
router.post('/reset-password', limites.enlace, resetPassword);

// ==================== RUTAS OAUTH ====================

// GET /api/auth/providers - Formas de entrar disponibles
router.get('/providers', providers);

// GET /api/auth/google - Ir a Google
router.get('/google', iniciarGoogle);

// GET /api/auth/google/callback - Volver de Google
router.get('/google/callback', volverDeGoogle);

// POST /api/auth/oauth/complete - Entregar la sesión a la app, una sola vez
router.post('/oauth/complete', completarGoogle);

// ==================== RUTAS PROTEGIDAS ====================

// GET /api/auth/verify - Verificar token y obtener info del usuario
router.get('/verify', authenticateToken, verifyToken);

// POST /api/auth/logout - Cerrar sesión
router.post('/logout', authenticateToken, logout);

// PUT /api/auth/change-password - Cambiar contraseña
router.put('/change-password', authenticateToken, limites.cambioDeContrasena, changePassword);

module.exports = router;