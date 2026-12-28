const { body } = require('express-validator');
const { campo, esDecimal, esEntero, esTexto, esUUID } = require('../../shared/middleware/validators');
const validation = require('../../shared/middleware/validation');
const { TEST_CARDS } = require('./test-cards');

const MAX_PER_PRODUCT = 10;
const METHODS = ['tarjeta', 'paypal_demo', 'paypal', 'puntos'];

const isIdList = (value) =>
  Array.isArray(value) && value.length <= 50 && value.every((id) => esEntero(id)) && new Set(value.map(Number)).size === value.length;

const isProduct = (item) =>
  esEntero(item?.productoId) &&
  esEntero(item.cantidad, 1, MAX_PER_PRODUCT) &&
  (item.tamanoId == null || esEntero(item.tamanoId)) &&
  (item.extrasIds == null || isIdList(item.extrasIds)) &&
  (item.notas == null || esTexto(item.notas, 500, 0));

const purchaseRules = [
  campo('reservaId', esUUID, 'La reserva no es válida', { opcional: true }),
  campo('productos', (v) => Array.isArray(v) && v.length <= 50, 'Los productos deben ser una lista', { opcional: true }),
  campo('productos.*', isProduct, `Cada producto necesita una cantidad de 1 a ${MAX_PER_PRODUCT} y opciones válidas`),
  campo('puntos', (v) => esEntero(v, 0), 'Los puntos deben ser un número entero', { opcional: true })
];

const paymentRules = [
  campo('clave', esUUID, 'Falta la clave del pago'),
  campo('metodo', (v) => METHODS.includes(v), 'El método de pago no es válido'),
  body('tarjeta').custom((card, { req }) => {
    if (req.body.metodo === 'tarjeta' && !TEST_CARDS.includes(card)) throw new Error('Elige una tarjeta de prueba');
    return true;
  }),
  campo('totalEsperado', (v) => esDecimal(v, 0, 1000000), 'El total no es válido', { opcional: true }),
  campo('cliente.nombre', (v) => esTexto(v, 255, 2), 'Escribe tu nombre (de 2 a 255 caracteres)'),
  body('cliente.email').isString().bail().trim().isEmail().isLength({ max: 255 }).withMessage('Escribe un correo válido'),
  campo('cliente.telefono', (v) => v === '' || (esTexto(v, 20) && /^\+?[\d\s()-]{7,20}$/.test(v)), 'El teléfono no es válido', {
    opcional: true
  }),
  ...purchaseRules,
  validation
];

/** Solo lo que hace falta para calcular la compra. Cualquier precio que llegue se queda fuera */
const readPurchase = ({ reservaId, productos, puntos }) => ({
  reservaId: reservaId?.toLowerCase() ?? null,
  productos: (productos ?? []).map((item) => ({
    productoId: Number(item.productoId),
    cantidad: Number(item.cantidad),
    tamanoId: item.tamanoId == null ? null : Number(item.tamanoId),
    extrasIds: (item.extrasIds ?? []).map(Number).sort((a, b) => a - b),
    notas: item.notas?.trim() || null
  })),
  puntos: Number(puntos ?? 0)
});

const readPayment = ({ metodo, tarjeta, cliente, ...purchase }) => ({
  metodo,
  tarjeta: metodo === 'tarjeta' ? tarjeta : null,
  cliente: { nombre: cliente.nombre.trim(), email: cliente.email.trim(), telefono: cliente.telefono?.trim() || null },
  ...readPurchase(purchase)
});

module.exports = { quoteRules: [...purchaseRules, validation], paymentRules, readPurchase, readPayment };
