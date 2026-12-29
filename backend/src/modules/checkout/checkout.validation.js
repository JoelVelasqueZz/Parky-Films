const { body } = require('express-validator');
const { campo, esDecimal, esEntero, esFecha, esTexto, esUUID } = require('../../shared/middleware/validators');
const validation = require('../../shared/middleware/validation');
const { TEST_CARDS } = require('./test-cards');
const { billingFields } = require('../account/account.validation');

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

/** El día en que se retira un pedido solo del bar: hoy o uno de los siete siguientes, en Ecuador */
const isPickupDay = (value) => {
  const day = (offset) => new Date(Date.now() + offset * 24 * 60 * 60 * 1000).toLocaleDateString('en-CA', { timeZone: 'America/Guayaquil' });
  return esFecha(value) && value >= day(0) && value <= day(7);
};

const purchaseRules = [
  campo('retiro', isPickupDay, 'El día de retiro va de hoy a siete días', { opcional: true }),
  campo('reservaId', esUUID, 'La reserva no es válida', { opcional: true }),
  campo('productos', (v) => Array.isArray(v) && v.length <= 50, 'Los productos deben ser una lista', { opcional: true }),
  campo('productos.*', isProduct, `Cada producto necesita una cantidad de 1 a ${MAX_PER_PRODUCT} y opciones válidas`),
  campo('puntos', (v) => esEntero(v, 0), 'Los puntos deben ser un número entero', { opcional: true })
];

const paymentRules = [
  campo('clave', esUUID, 'Falta la clave del pago'),
  campo('metodo', (v) => METHODS.includes(v), 'El método de pago no es válido'),
  body('tarjeta').custom((card, { req }) => {
    if (req.body.metodo === 'tarjeta' && req.body.tarjetaId == null && !TEST_CARDS.includes(card)) {
      throw new Error('Elige una tarjeta de prueba');
    }
    return true;
  }),
  campo('tarjetaId', (v) => esEntero(v), 'La tarjeta no es válida', { opcional: true }),
  // Los datos de la factura solo se revisan si llegan
  async (req, res, next) => {
    if (req.body.facturacion != null) for (const rule of billingFields('facturacion.')) await rule.run(req);
    next();
  },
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
const readPurchase = ({ reservaId, productos, puntos, retiro }) => ({
  ...(retiro && { retiro }),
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

const readBilling = ({ documentoTipo, documento, nombre, direccion }) => ({
  documentoTipo,
  documento,
  nombre: nombre.trim(),
  direccion: direccion?.trim() || null
});

const readPayment = ({ metodo, tarjeta, tarjetaId, facturacion, cliente, ...purchase }) => ({
  metodo,
  // Con una tarjeta guardada no se elige otra de prueba
  tarjeta: metodo === 'tarjeta' && tarjetaId == null ? tarjeta : null,
  ...(metodo === 'tarjeta' && tarjetaId != null && { tarjetaId: Number(tarjetaId) }),
  ...(facturacion && { facturacion: readBilling(facturacion) }),
  cliente: { nombre: cliente.nombre.trim(), email: cliente.email.trim(), telefono: cliente.telefono?.trim() || null },
  ...readPurchase(purchase)
});

module.exports = { quoteRules: [...purchaseRules, validation], paymentRules, readPurchase, readPayment };
