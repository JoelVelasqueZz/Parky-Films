/** El pedido del bar: pagado → preparando → listo → entregado. Si nadie lo retira, no_retirado */
const barOrders = require('./bar-orders.repository');
const screenCode = require('./screen-code');
const orders = require('../orders/orders.repository');
const holds = require('../holds/holds.repository');
const QRCode = require('qrcode');
const { transaction } = require('../../shared/db');
const { ApiError, conflict, notFound } = require('../../shared/errors');

/** Lo que muestra la pantalla del bar: un enlace que se abre con la cámara del teléfono, y su código corto */
const screen = async () => {
  const { codigo, segundos } = screenCode.current();
  const url = `${process.env.FRONTEND_URL || 'http://localhost:4200'}/retiro?codigo=${codigo}`;
  return { codigo, url, qr: await QRCode.toDataURL(url, { margin: 2, width: 480 }), segundos };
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

module.exports = {
  screen,
  request,
  advance,
  findMine: barOrders.findByUser,
  findForStaff: barOrders.findForStaff,
  expire: barOrders.expire
};
