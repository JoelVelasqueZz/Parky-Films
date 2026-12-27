const express = require('express');
const router = express.Router();
const { campo, validarParametros, esCorreo, esTexto } = require('../middleware/validadores');
const validation = require('../middleware/validation');
const limites = require('../middleware/limites');
validarParametros(router);
const {
  getAllUsers,
  getUserById,
  updateUser,
  setUserStatus,
  deleteUser,
  searchUsers,
  getUserStats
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

// ==================== RUTAS ESPECÍFICAS PRIMERO ====================

// GET /api/users/search?q=termino - Buscar usuarios (solo admin)
router.get('/search', requireAdmin, searchUsers);

// GET /api/users/stats - Estadísticas de usuarios (solo admin)
router.get('/stats', requireAdmin, getUserStats);

// ==================== RUTAS GENERALES ====================

// GET /api/users - Obtener todos los usuarios (solo admin)
router.get('/', requireAdmin, getAllUsers);

// GET /api/users/:id - Obtener usuario por ID (admin o el mismo usuario)
router.get('/:id', requireAdminOrSelf, getUserById);

// PUT /api/users/:id - Actualizar usuario (admin o el mismo usuario)
router.put('/:id', requireAdminOrSelf, validarUsuario, limitarPassword, updateUser);

// PATCH /api/users/:id/status - Activar o desactivar la cuenta: { activo } (solo admin)
router.patch('/:id/status', requireAdmin, validarEstado, setUserStatus);

// DELETE /api/users/:id - Desactivar la cuenta, sin borrar sus datos (solo admin)
router.delete('/:id', requireAdmin, deleteUser);

module.exports = router;