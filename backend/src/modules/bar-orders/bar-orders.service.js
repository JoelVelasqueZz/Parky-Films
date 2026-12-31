/** El pedido del bar: pagado → preparando → listo → entregado. Si nadie lo retira, no_retirado */
const barOrders = require('./bar-orders.repository');
const screenCode = require('./screen-code');
const orders = require('../orders/orders.repository');
const holds = require('../holds/holds.repository');
const QRCode = require('qrcode');
const { transaction } = require('../../shared/db');
const { qrContent, readCode } = require('../../shared/ticket-code');
const { ApiError, conflict, notFound } = require('../../shared/errors');

let drawn = {};

/** Lo que muestra la pantalla del bar: un enlace que se abre con la cámara del teléfono, y su código corto */
const screen = async () => {
  const { codigo, segundos } = screenCode.current();
  const url = `${process.env.FRONTEND_URL || 'http://localhost:4200'}/retiro?codigo=${codigo}`;
  // Dibujarlo ocupa el procesador y no cambia mientras dure el código: se hace una vez
  if (drawn.url !== url) drawn = { url, qr: QRCode.toDataURL(url, { margin: 2, width: 480 }) };
  return { codigo, url, qr: await drawn.qr, segundos };
};

const request = async (userId, code, orderId) => {
  if (!screenCode.isValid(code)) {
    throw new ApiError(400, 'QR_EXPIRED', 'Ese código ya cambió. Escanea el que está ahora en la pantalla del bar');
  }
  const started = await transaction(async (db) => {
    // El mismo bloqueo que usa cancelar: un pedido no se cancela y se prepara a la vez
    await holds.lockUser(userId, db);
    return barOrders.startToday(userId, orderId ?? null, db);
  });
  if (started.length === 0) throw conflict('No tienes nada pendiente de preparar para hoy', 'NOTHING_TO_PREPARE');
  return { pedidos: started };
};

// Desde qué estado se llega a cada uno: no se salta ninguno
const PREVIOUS = { preparando: 'pagado', listo: 'preparando', entregado: 'listo' };

const advance = (orderId, state, staff) =>
  transaction(async (db) => {
    await orders.lock(orderId, db);
    const updated = await barOrders.advance(orderId, PREVIOUS[state], state, staff.id, db);
    if (updated) return updated;
    const current = await barOrders.find(orderId, db);
    if (!current) throw notFound('Pedido no encontrado', 'ORDER_NOT_FOUND');
    throw conflict(`El pedido está «${current.estado.replace('_', ' ')}»: no puede pasar a «${state}»`, 'INVALID_STATE');
  });

/** El personal lee el QR de la compra: si toca hoy, empieza. No gasta la entrada */
const scan = async (text) => {
  const code = readCode(text);
  const order = code && (await barOrders.findOrderByCode(code));
  if (!order) return { resultado: 'falsa' };
  return transaction(async (db) => {
    await orders.lock(order.id, db);
    const started = await barOrders.startToday(null, order.id, db);
    const found = await barOrders.findScanned(order.id, db);
    if (!found) return { resultado: 'sin_snacks' };
    const { ordenEstado, ...pedido } = found;
    if (ordenEstado !== 'completada') return { resultado: 'cancelada', pedido };
    if (started.length > 0) return { resultado: 'iniciado', pedido };
    return { resultado: pedido.estado === 'pagado' ? 'otro_dia' : pedido.estado, pedido };
  });
};

const PENDING = ['pagado', 'preparando', 'listo'];

/** Con qué QR se retira, mientras quede algo por retirar */
const withQr = ({ codigo, soloBar, ...order }) => ({ ...order, qr: codigo && PENDING.includes(order.estado) ? qrContent(codigo, soloBar) : null });

const findMine = async (userId) => (await barOrders.findByUser(userId)).map(withQr);

module.exports = {
  scan,
  withQr,
  screen,
  request,
  advance,
  findMine,
  findForStaff: barOrders.findForStaff,
  expire: barOrders.expire
};
