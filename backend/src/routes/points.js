const express = require('express');
const router = express.Router();
require('../middleware/validadores').validarParametros(router);
const pointsController = require('../controllers/points/pointsController');
const { authenticateToken } = require('../middleware/auth');
const { param, query } = require('express-validator');
const validation = require('../middleware/validation');
const { MAX_ENTERO } = require('../middleware/validadores');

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

// ==================== RUTAS DE GESTIÓN DE PUNTOS ====================

/**
 * @route POST /api/points/welcome
 * @desc Otorgar puntos de bienvenida al usuario
 * @access Private
 */
router.post('/welcome', (req, res) => {
  pointsController.giveWelcomePoints(req, res);
});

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
  console.error('Error en rutas de puntos:', error);
  
  res.status(500).json({
    success: false,
    message: 'Error interno del servidor',
    error: process.env.NODE_ENV === 'development' ? error.message : 'Error en el sistema de puntos'
  });
});

module.exports = router;