const express = require('express');
const router = express.Router();
require('../shared/middleware/validators').validarParametros(router);
const {
  getUserHistory,
  addToHistory,
  clearUserHistory,
  getUserHistoryStats,
  // Métodos para admin
  getUserHistoryById,
} = require('../controllers/history/historyController');

const { authenticateToken, requireAdmin } = require('../middleware/auth');
const { campo, esEntero } = require('../shared/middleware/validators');
const validation = require('../shared/middleware/validation');

// Todas las rutas requieren autenticación
router.use(authenticateToken);

// ==================== RUTAS ESPECÍFICAS PRIMERO ====================

// GET /api/history/stats - Estadísticas de historial del usuario actual
router.get('/stats', getUserHistoryStats);

// DELETE /api/history/clear - Limpiar historial del usuario actual
router.delete('/clear', clearUserHistory);

// GET /api/history/:userId - Obtener historial de usuario específico (solo admin)
router.get('/:userId', requireAdmin, getUserHistoryById);

// ==================== RUTAS GENERALES (USUARIO ACTUAL) ====================

// GET /api/history - Obtener historial del usuario actual
router.get('/', getUserHistory);

// POST /api/history - Agregar item al historial del usuario actual
router.post('/', campo('peliculaId', (v) => esEntero(v), 'ID de película inválido'), validation, addToHistory);

module.exports = router;