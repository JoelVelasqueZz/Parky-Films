const orders = require('./orders.repository');
const cancellation = require('./cancellation.service');
const changes = require('./changes.repository');
const barOrders = require('../bar-orders/bar-orders.repository');
const { qrDataUrl } = require('../../shared/ticket-code');
const { getSettings } = require('../../shared/settings/settings.service');
const { asyncHandler } = require('../../shared/middleware/error-handler');
const { forbidden, notFound } = require('../../shared/errors');

const orderNotFound = () => notFound('Orden no encontrada', 'ORDER_NOT_FOUND');

const getUserOrders = asyncHandler(async (req, res) => {
  const page = parseInt(req.query.page) || 1;
  const limit = parseInt(req.query.limit) || 20;
  const { tipo: kind, estado: state } = req.query;
  const { cancelacionMinutos } = await getSettings();
  const [data, total] = await Promise.all([
    orders.findByUser(req.user.id, { kind, state, limit, offset: (page - 1) * limit, minutes: cancelacionMinutos }),
    orders.countByUser(req.user.id, kind, state)
  ]);
  res.json({ data, pagination: { page, limit, total, hasMore: page * limit < total } });
});

const getOrderStats = asyncHandler(async (req, res) => {
  res.json({ data: await orders.stats(req.user.role === 'admin' ? null : req.user.id) });
});

/** Con el QR ya dibujado: es lo que se muestra en la entrada */
const getUpcomingTickets = asyncHandler(async (req, res) => {
  const tickets = await orders.findUpcomingTickets(req.user.id);
  res.json({ data: await Promise.all(tickets.map(async (ticket) => ({ ...ticket, codigoQr: await qrDataUrl(ticket.codigoEntrada) }))) });
});

const getOrderById = asyncHandler(async (req, res) => {
  const order = await orders.findById(req.params.orderId);
  if (!order) throw orderNotFound();
  if (req.user.role !== 'admin' && order.usuarioId !== req.user.id) {
    throw forbidden('No tienes permisos para ver esta orden');
  }
  // Una compra cancelada ya no tiene con qué entrar
  const code = order.estado === 'completada' ? order.codigoEntrada : null;
  const [cambio, pedidoBar] = await Promise.all([changes.findForOrder(order.id), barOrders.findDay(order.id)]);
  res.json({ data: { ...order, codigoEntrada: code, codigoQr: code && (await qrDataUrl(code)), cambio, pedidoBar: pedidoBar ?? null } });
});

const getCancellation = asyncHandler(async (req, res) => {
  res.json({ data: await cancellation.preview(req.params.orderId, req.user) });
});

/** `reembolsoEsperado`: lo que vio quien cancela. Si ya no es eso, se avisa antes de cancelar */
const cancelOrder = asyncHandler(async (req, res) => {
  const expected = req.body?.reembolsoEsperado;
  res.json({ data: await cancellation.cancel(req.params.orderId, req.user, expected == null ? undefined : Number(expected)) });
});

const answerChange = asyncHandler(async (req, res) => {
  res.json({ data: await cancellation.respond(req.params.orderId, req.user, req.body.respuesta) });
});

module.exports = {
  answerChange,
  getUserOrders,
  getOrderStats,
  getUpcomingTickets,
  getOrderById,
  getCancellation,
  cancelOrder
};
