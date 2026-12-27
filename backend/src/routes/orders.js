const express = require('express');
const router = express.Router();
require('../middleware/validadores').validarParametros(router);
const orderController = require('../controllers/orders/orderController');
const checkoutController = require('../controllers/orders/checkoutController');
const { authenticateToken } = require('../middleware/auth');
const { body, param, query } = require('express-validator');
const validation = require('../middleware/validation');
const { campo, esEntero, esDecimal, esTexto, esUUID } = require('../middleware/validadores');

// Lo que necesita cada item para consultarse o venderse. El precio lo decidirá el servidor en la fase de compras
const validarCarrito = [
  campo('cartItems', (v) => Array.isArray(v) && v.length >= 1 && v.length <= 50, 'El carrito debe contener entre 1 y 50 items'),
  campo('cartItems.*.tipo', (v) => ['pelicula', 'bar'].includes(v), 'Tipo de item inválido'),
  campo('cartItems.*.cantidad', (v) => esEntero(v, 1, 20), 'Cantidad debe estar entre 1 y 20'),
  campo('cartItems.*.precio', (v) => esDecimal(v), 'El precio no es válido'),
  campo('cartItems.*', (item) => {
    if (!item || item.tipo !== 'pelicula') return true;
    const asientos = item.asientos_seleccionados ?? [];
    return Boolean(item.pelicula) && esUUID(item.funcion?.id) && Array.isArray(asientos) && asientos.length <= 20 &&
      asientos.every((a) => typeof a === 'string' && /^[A-Z]\d{1,3}$/.test(a));
  }, 'La función o los asientos no son válidos'),
  campo('cartItems.*', (item) => {
    if (!item || item.tipo !== 'bar') return true;
    return esEntero(item.barProduct?.id ?? item.producto_id) && esEntero(item.producto_id ?? item.barProduct?.id) &&
      (item.barOptions?.notas == null || esTexto(item.barOptions.notas, 1000, 0));
  }, 'El producto del bar no es válido')
];

// ==================== MIDDLEWARE GLOBAL ====================
// Todas las rutas requieren autenticación
router.use(authenticateToken);

// ==================== RUTAS DE CHECKOUT ====================

/**
 * @route POST /api/orders/checkout/initialize
 * @desc Inicializar proceso de checkout
 * @access Private
 */
router.post('/checkout/initialize',
  validarCarrito,
  validation,
  checkoutController.initializeCheckout
);

/**
 * @route POST /api/orders/checkout/validate
 * @desc Validar disponibilidad de items del carrito
 * @access Private
 */
router.post('/checkout/validate',
  validarCarrito,
  validation,
  checkoutController.validateAvailability
);

/**
 * @route POST /api/orders/checkout/apply-points
 * @desc Aplicar puntos al checkout
 * @access Private
 */
router.post('/checkout/apply-points',
  [
    campo('puntosAUsar', (v) => esEntero(v), 'Cantidad de puntos debe ser mayor a 0'),
    campo('total', (v) => esDecimal(v, 0.01, 10000000), 'Total requerido')
  ],
  validation,
  checkoutController.applyPoints
);

/**
 * @route POST /api/orders/checkout/process
 * @desc Procesar pago y crear orden
 * @access Private
 */
router.post('/checkout/process',
  [
    body('nombre_cliente')
      .trim()
      .isLength({ min: 2, max: 255 })
      .withMessage('Nombre del cliente requerido (2-255 caracteres)'),
    body('email_cliente')
      .isEmail()
      .normalizeEmail()
      .withMessage('Email válido requerido'),
    body('telefono_cliente')
      .optional()
      .isMobilePhone()
      .withMessage('Número de teléfono inválido'),
    body('metodo_pago')
      .isIn(['tarjeta', 'paypal'])
      .withMessage('Método de pago inválido'),
    ...validarCarrito,
    body('paypal.transaction_id')
      .if(body('metodo_pago').equals('paypal'))
      .custom((v) => esTexto(v, 255))
      .withMessage('ID de transacción de PayPal requerido'),
    campo('paypal.payer_id', (v) => esTexto(v, 255, 0), 'Datos de PayPal inválidos', { opcional: true }),
    campo('paypal.status', (v) => esTexto(v, 50, 0), 'Datos de PayPal inválidos', { opcional: true })
  ],
  validation,
  checkoutController.processPayment
);

/**
 * @route GET /api/orders
 * @desc Obtener órdenes del usuario actual
 * @access Private
 */
router.get('/',
  [
    query('page')
      .optional()
      .isInt({ min: 1 })
      .withMessage('Página debe ser un número mayor a 0'),
    query('limit')
      .optional()
      .isInt({ min: 1, max: 100 })
      .withMessage('Límite debe estar entre 1 y 100')
  ],
  validation,
  orderController.getUserOrders
);

/**
 * @route GET /api/orders/stats
 * @desc Obtener estadísticas de órdenes del usuario
 * @access Private
 */
router.get('/stats',
  orderController.getOrderStats
);

/**
 * @route GET /api/orders/:orderId
 * @desc Obtener orden específica por ID
 * @access Private
 */
router.get('/:orderId',
  [
    param('orderId')
      .isUUID()
      .withMessage('ID de orden inválido')
  ],
  validation,
  orderController.getOrderById
);

/**
 * @route POST /api/orders/:orderId/cancel
 * @desc Cancelar orden
 * @access Private
 */
router.post('/:orderId/cancel',
  [
    param('orderId')
      .isUUID()
      .withMessage('ID de orden inválido')
  ],
  validation,
  orderController.cancelOrder
);

// ==================== MANEJO DE ERRORES ====================

// Middleware para capturar errores no manejados en las rutas
router.use((error, req, res, next) => {
  console.error('Error en rutas de órdenes:', error);
  
  res.status(500).json({
    success: false,
    message: 'Error interno del servidor',
    error: process.env.NODE_ENV === 'development' ? error.message : 'Error en el procesamiento de órdenes'
  });
});

module.exports = router;