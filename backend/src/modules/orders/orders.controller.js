const orders = require('./orders.repository');
const checkout = require('./checkout.service');
const { asyncHandler } = require('../../shared/middleware/error-handler');
const { badRequest, forbidden, notFound } = require('../../shared/errors');

const orderNotFound = () => notFound('Orden no encontrada', 'ORDER_NOT_FOUND');

const initializeCheckout = asyncHandler(async (req, res) => {
  res.json({ data: await checkout.initialize(req.user.id, req.body.cartItems) });
});

const validateAvailability = asyncHandler(async (req, res) => {
  res.json({ data: await checkout.checkAvailability(req.body.cartItems) });
});

const applyPoints = asyncHandler(async (req, res) => {
  res.json({ data: await checkout.applyPoints(req.user.id, Number(req.body.puntosAUsar), Number(req.body.total)) });
});

const processPayment = asyncHandler(async (req, res) => {
  res.status(201).json({ data: await checkout.pay(req.user.id, req.body) });
});

const getUserOrders = asyncHandler(async (req, res) => {
  const page = parseInt(req.query.page) || 1;
  const limit = parseInt(req.query.limit) || 20;
  const data = await orders.findByUser(req.user.id, limit, (page - 1) * limit);
  res.json({ data, pagination: { page, limit, total: data.length, hasMore: data.length === limit } });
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

const cancelOrder = asyncHandler(async (req, res) => {
  const { orderId } = req.params;
  const userId = req.user.role === 'admin' ? null : req.user.id;

  const cancelled = await orders.cancelPending(orderId, userId);
  if (cancelled) return res.json({ data: cancelled });

  // No se canceló: o no es suya (o no existe), o ya no estaba pendiente
  const order = await orders.findOwner(orderId);
  if (!order || (userId !== null && order.usuarioId !== userId)) throw orderNotFound();
  throw badRequest('Solo se pueden cancelar órdenes pendientes', 'ORDER_NOT_PENDING');
});

module.exports = {
  initializeCheckout,
  validateAvailability,
  applyPoints,
  processPayment,
  getUserOrders,
  getOrderStats,
  getOrderById,
  cancelOrder
};
