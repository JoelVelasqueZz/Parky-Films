const orders = require('./orders.repository');
const cancellation = require('./cancellation.service');
const { getSettings } = require('../../shared/settings/settings.service');
const { asyncHandler } = require('../../shared/middleware/error-handler');
const { forbidden, notFound } = require('../../shared/errors');

const orderNotFound = () => notFound('Orden no encontrada', 'ORDER_NOT_FOUND');

const getUserOrders = asyncHandler(async (req, res) => {
  const page = parseInt(req.query.page) || 1;
  const limit = parseInt(req.query.limit) || 20;
  const { cancelacionMinutos } = await getSettings();
  const [data, total] = await Promise.all([
    orders.findByUser(req.user.id, limit, (page - 1) * limit, cancelacionMinutos),
    orders.countByUser(req.user.id)
  ]);
  res.json({ data, pagination: { page, limit, total, hasMore: page * limit < total } });
});

const getOrderStats = asyncHandler(async (req, res) => {
  res.json({ data: await orders.stats(req.user.role === 'admin' ? null : req.user.id) });
});

const getOrderById = asyncHandler(async (req, res) => {
  const order = await orders.findById(req.params.orderId);
  if (!order) throw orderNotFound();
  if (req.user.role !== 'admin' && order.usuarioId !== req.user.id) {
    throw forbidden('No tienes permisos para ver esta orden');
  }
  res.json({ data: order });
});

const getCancellation = asyncHandler(async (req, res) => {
  res.json({ data: await cancellation.preview(req.params.orderId, req.user) });
});

/** `reembolsoEsperado`: lo que vio quien cancela. Si ya no es eso, se avisa antes de cancelar */
const cancelOrder = asyncHandler(async (req, res) => {
  const expected = req.body?.reembolsoEsperado;
  res.json({ data: await cancellation.cancel(req.params.orderId, req.user, expected == null ? undefined : Number(expected)) });
});

module.exports = {
  getUserOrders,
  getOrderStats,
  getOrderById,
  getCancellation,
  cancelOrder
};
