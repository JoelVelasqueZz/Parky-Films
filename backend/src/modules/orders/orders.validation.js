const { body, query } = require('express-validator');
const { campo, esEntero, esDecimal, esTexto, esUUID } = require('../../shared/middleware/validators');

const isTicket = (item) => {
  const seats = item.asientosSeleccionados ?? [];
  return Boolean(item.pelicula) && esUUID(item.funcion?.id) && Array.isArray(seats) && seats.length <= 20 &&
    seats.every((seat) => typeof seat === 'string' && /^[A-Z]\d{1,3}$/.test(seat));
};

const isBarItem = (item) =>
  esEntero(item.barProduct?.id ?? item.productoId) && esEntero(item.productoId ?? item.barProduct?.id) &&
  (item.barOptions?.notas == null || esTexto(item.barOptions.notas, 1000, 0));

const cartRules = [
  campo('cartItems', (v) => Array.isArray(v) && v.length >= 1 && v.length <= 50, 'El carrito debe contener entre 1 y 50 items'),
  campo('cartItems.*.tipo', (v) => ['pelicula', 'bar'].includes(v), 'Tipo de item inválido'),
  campo('cartItems.*.cantidad', (v) => esEntero(v, 1, 20), 'Cantidad debe estar entre 1 y 20'),
  campo('cartItems.*.precio', (v) => esDecimal(v), 'El precio no es válido'),
  campo('cartItems.*', (item) => !item || item.tipo !== 'pelicula' || isTicket(item), 'La función o los asientos no son válidos'),
  campo('cartItems.*', (item) => !item || item.tipo !== 'bar' || isBarItem(item), 'El producto del bar no es válido')
];

const applyPointsRules = [
  campo('puntosAUsar', (v) => esEntero(v), 'Cantidad de puntos debe ser mayor a 0'),
  campo('total', (v) => esDecimal(v, 0.01, 10000000), 'Total requerido')
];

const paymentRules = [
  body('nombreCliente').trim().isLength({ min: 2, max: 255 }).withMessage('Nombre del cliente requerido (2-255 caracteres)'),
  body('emailCliente').isEmail().normalizeEmail().withMessage('Email válido requerido'),
  body('telefonoCliente').optional().isMobilePhone().withMessage('Número de teléfono inválido'),
  body('metodoPago').isIn(['tarjeta', 'paypal']).withMessage('Método de pago inválido'),
  ...cartRules,
  body('paypal.transactionId').if(body('metodoPago').equals('paypal')).custom((v) => esTexto(v, 255))
    .withMessage('ID de transacción de PayPal requerido'),
  campo('paypal.payerId', (v) => esTexto(v, 255, 0), 'Datos de PayPal inválidos', { opcional: true }),
  campo('paypal.status', (v) => esTexto(v, 50, 0), 'Datos de PayPal inválidos', { opcional: true })
];

const listRules = [
  query('page').optional().isInt({ min: 1 }).withMessage('Página debe ser un número mayor a 0'),
  query('limit').optional().isInt({ min: 1, max: 100 }).withMessage('Límite debe estar entre 1 y 100')
];

const cancelRules = [campo('reembolsoEsperado', (v) => esDecimal(v, 0, 1000000), 'El reembolso no es válido', { opcional: true })];

module.exports = { cartRules, applyPointsRules, paymentRules, listRules, cancelRules };
