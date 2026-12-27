const express = require('express');
const router = express.Router();
require('../shared/middleware/validators').validarParametros(router);
const {
  getUserFavorites,
  addToFavorites,
  removeFromFavorites,
  checkIfFavorite,
  clearAllFavorites,
  //   CONTROLADORES PARA ADMIN
  getUserFavoritesById,
} = require('../controllers/favorites/favoritesController');

const { authenticateToken, requireAdmin } = require('../middleware/auth');
const { campo, esEntero } = require('../shared/middleware/validators');
const validation = require('../shared/middleware/validation');

// Todas las rutas requieren autenticación
router.use(authenticateToken);

// DELETE /api/favorites/clear - Limpiar todas las favoritas del usuario actual
router.delete('/clear', clearAllFavorites);

// GET /api/favorites/check/:peliculaId - Verificar si está en favoritas (usuario actual)
router.get('/check/:peliculaId', checkIfFavorite);

// ==================== RUTAS DE ADMIN (ESPECÍFICAS POR USUARIO) ====================

//  GET /api/favorites/:userId - Obtener favoritas de usuario específico (solo admin)
router.get('/:userId', requireAdmin, getUserFavoritesById);

// ==================== RUTAS GENERALES (USUARIO ACTUAL) ====================

// GET /api/favorites - Obtener favoritas del usuario actual
router.get('/', getUserFavorites);

// POST /api/favorites - Agregar película a favoritas del usuario actual
router.post('/', campo('peliculaId', (v) => esEntero(v), 'ID de película inválido'), validation, addToFavorites);

// DELETE /api/favorites/:peliculaId - Remover película de favoritas del usuario actual
router.delete('/:peliculaId', removeFromFavorites);

module.exports = router;