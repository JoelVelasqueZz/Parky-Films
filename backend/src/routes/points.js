const express = require('express');
const router = express.Router();
require('../middleware/validadores').validarParametros(router);
const pointsController = require('../controllers/points/pointsController');
const { authenticateToken } = require('../middleware/auth');
const { requireAdmin } = require('../middleware/admin');
const { body, param, query } = require('express-validator');
const validation = require('../middleware/validation');
const { campo, esEntero, MAX_ENTERO } = require('../middleware/validadores');
const { query: consultar } = require('../config/database');

// Sin esta comprobación, consultar los puntos de un usuario que no existe intenta crearle un saldo
const exigirUsuario = (leerId) => async (req, res, next) => {
  try {
    const { rowCount } = await consultar('SELECT 1 FROM usuarios WHERE id = $1', [leerId(req)]);
    if (rowCount > 0) return next();
    res.status(404).json({ success: false, message: 'Usuario no encontrado' });
  } catch (error) {
    next(error);
  }
};

// ==================== MIDDLEWARE GLOBAL ====================
// Todas las rutas requieren autenticación
router.use(authenticateToken);

// ==================== RUTAS PRINCIPALES DE PUNTOS ====================

/**
 * @route GET /api/points
 * @desc Obtener puntos del usuario actual
 * @access Private
 */
router.get('/', (req, res) => {
  pointsController.getUserPoints(req, res);
});

/**
 * @route GET /api/points/stats
 * @desc Obtener estadísticas completas de puntos del usuario
 * @access Private
 */
router.get('/stats', (req, res) => {
  pointsController.getUserPointsStats(req, res);
});

/**
 * @route GET /api/points/history
 * @desc Obtener historial de transacciones de puntos
 * @access Private
 */
router.get('/history',
  [
    query('page')
      .optional()
      .isInt({ min: 1, max: MAX_ENTERO })
      .withMessage('Página debe ser un número mayor a 0'),
    query('limit')
      .optional()
      .isInt({ min: 1, max: 100 })
      .withMessage('Límite debe estar entre 1 y 100')
  ],
  validation,
  (req, res) => {
    pointsController.getPointsHistory(req, res);
  }
);

/**
 * @route GET /api/points/config
 * @desc Obtener configuración del sistema de puntos
 * @access Private
 */
router.get('/config', (req, res) => {
  pointsController.getSystemConfig(req, res);
});

// ==================== RUTAS DE GESTIÓN DE PUNTOS ====================

/**
 * @route POST /api/points/welcome
 * @desc Otorgar puntos de bienvenida al usuario
 * @access Private
 */
router.post('/welcome', (req, res) => {
  pointsController.giveWelcomePoints(req, res);
});

/**
 * @route POST /api/points/use
 * @desc Usar/canjear puntos del usuario
 * @access Private
 */
router.post('/use',
  [
    campo('puntos', (v) => esEntero(v), 'Cantidad de puntos debe ser mayor a 0'),
    body('concepto')
      .trim()
      .isLength({ min: 3, max: 255 })
      .withMessage('Concepto requerido (3-255 caracteres)'),
    body('metadata')
      .optional()
      .isObject()
      .withMessage('Metadata debe ser un objeto')
  ],
  validation,
  (req, res) => {
    pointsController.usePoints(req, res);
  }
);

/**
 * @route GET /api/points/check
 * @desc Verificar disponibilidad de puntos
 * @access Private
 */
router.get('/check',
  [
    query('puntos')
      .isInt({ min: 1, max: MAX_ENTERO })
      .withMessage('Cantidad de puntos requerida')
  ],
  validation,
  (req, res) => {
    pointsController.checkPointsAvailability(req, res);
  }
);

// ==================== RUTAS DE ADMINISTRACIÓN ====================

/**
 * @route POST /api/points/admin/add
 * @desc Agregar puntos manualmente a un usuario (solo admin)
 * @access Admin
 */
router.post('/admin/add',
  requireAdmin,
  [
    campo('userId', (v) => esEntero(v), 'ID de usuario requerido'),
    campo('puntos', (v) => esEntero(v, 1, 1000000), 'Cantidad de puntos debe estar entre 1 y 1000000'),
    body('concepto')
      .trim()
      .isLength({ min: 3, max: 255 })
      .withMessage('Concepto requerido (3-255 caracteres)'),
    body('metadata')
      .optional()
      .isObject()
      .withMessage('Metadata debe ser un objeto')
  ],
  validation,
  exigirUsuario((req) => req.body.userId),
  (req, res) => {
    pointsController.addPointsManually(req, res);
  }
);

/**
 * @route GET /api/points/admin/user/:userId
 * @desc Obtener puntos de un usuario específico (solo admin)
 * @access Admin
 */
router.get('/admin/user/:userId',
  requireAdmin,
  exigirUsuario((req) => req.params.userId),
  [
    param('userId')
      .isInt({ min: 1, max: MAX_ENTERO })
      .withMessage('ID de usuario inválido')
  ],
  validation,
  async (req, res) => {
    try {
      const { userId } = req.params;
      
      // Temporalmente modificar el request para simular el usuario
      const originalUser = req.user;
      req.user = { ...req.user, id: parseInt(userId) };
      
      await pointsController.getUserPointsStats(req, res);
      
      // Restaurar el usuario original
      req.user = originalUser;
    } catch (error) {
      res.status(500).json({
        success: false,
        message: 'Error al obtener puntos del usuario',
        error: process.env.NODE_ENV === 'development' ? error.message : 'Error interno'
      });
    }
  }
);

/**
 * @route GET /api/points/admin/user/:userId/history
 * @desc Obtener historial de puntos de un usuario específico (solo admin)
 * @access Admin
 */
router.get('/admin/user/:userId/history',
  requireAdmin,
  exigirUsuario((req) => req.params.userId),
  [
    param('userId')
      .isInt({ min: 1, max: MAX_ENTERO })
      .withMessage('ID de usuario inválido'),
    query('page')
      .optional()
      .isInt({ min: 1, max: MAX_ENTERO })
      .withMessage('Página debe ser un número mayor a 0'),
    query('limit')
      .optional()
      .isInt({ min: 1, max: 100 })
      .withMessage('Límite debe estar entre 1 y 100')
  ],
  validation,
  async (req, res) => {
    try {
      const { userId } = req.params;
      
      // Temporalmente modificar el request para simular el usuario
      const originalUser = req.user;
      req.user = { ...req.user, id: parseInt(userId) };
      
      await pointsController.getPointsHistory(req, res);
      
      // Restaurar el usuario original
      req.user = originalUser;
    } catch (error) {
      res.status(500).json({
        success: false,
        message: 'Error al obtener historial del usuario',
        error: process.env.NODE_ENV === 'development' ? error.message : 'Error interno'
      });
    }
  }
);

// ==================== RUTAS DE UTILIDADES ====================

/**
 * @route GET /api/points/value/:puntos
 * @desc Obtener valor en dólares de una cantidad de puntos
 * @access Private
 */
router.get('/value/:puntos',
  [
    param('puntos')
      .isInt({ min: 0 })
      .withMessage('Cantidad de puntos debe ser un número mayor o igual a 0')
  ],
  validation,
  (req, res) => {
    try {
      const { puntos } = req.params;
      const Points = require('../models/Points');
      const pointsModel = new Points();
      
      const valor = pointsModel.getPointsValue(parseInt(puntos));
      
      res.json({
        success: true,
        data: {
          puntos: parseInt(puntos),
          valor_dolares: valor,
          equivalencia: `${puntos} puntos = $${valor.toFixed(2)}`
        }
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        message: 'Error al calcular valor',
        error: process.env.NODE_ENV === 'development' ? error.message : 'Error interno'
      });
    }
  }
);

// ==================== MANEJO DE ERRORES ====================

// Middleware para capturar errores no manejados en las rutas
router.use((error, req, res, next) => {
  console.error('❌ Error en rutas de puntos:', error);
  
  res.status(500).json({
    success: false,
    message: 'Error interno del servidor',
    error: process.env.NODE_ENV === 'development' ? error.message : 'Error en el sistema de puntos'
  });
});

module.exports = router;