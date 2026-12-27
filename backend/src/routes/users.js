const express = require('express');
const router = express.Router();
const { campo, validarParametros, esCorreo, esTexto } = require('../shared/middleware/validators');
const validation = require('../shared/middleware/validation');
const limites = require('../shared/middleware/limits');
validarParametros(router);
const {
  getAllUsers,
  updateUser,
  setUserStatus,
} = require('../controllers/auth/userController');

const { authenticateToken, requireAdmin, requireAdminOrSelf } = require('../middleware/auth');

const opcional = { opcional: true };
const validarUsuario = [
  campo('nombre', (v) => esTexto(v, 255), 'Escribe un nombre de hasta 255 caracteres', opcional),
  campo('email', esCorreo, 'Escribe un correo válido', opcional),
  campo('avatar', (v) => esTexto(v, 500, 0), 'El avatar no es válido', opcional),
  campo('role', (v) => ['admin', 'cliente'].includes(v), 'El rol debe ser admin o cliente', opcional),
  validation
];
const validarEstado = [campo('activo', (v) => typeof v === 'boolean', 'Indica si la cuenta queda activa'), validation];

// Quien use una sesión ajena no puede probar contraseñas por aquí: comparte el límite con el cambio de contraseña
const limitarPassword = (req, res, next) =>
  req.body.passwordActual ? limites.cambioDeContrasena(req, res, next) : next();

// Todas las rutas requieren autenticación
router.use(authenticateToken);

// ==================== RUTAS GENERALES ====================

// GET /api/users - Obtener todos los usuarios (solo admin)
router.get('/', requireAdmin, getAllUsers);

// PUT /api/users/:id - Actualizar usuario (admin o el mismo usuario)
router.put('/:id', requireAdminOrSelf, validarUsuario, limitarPassword, updateUser);

// PATCH /api/users/:id/status - Activar o desactivar la cuenta: { activo } (solo admin)
router.patch('/:id/status', requireAdmin, validarEstado, setUserStatus);

module.exports = router;