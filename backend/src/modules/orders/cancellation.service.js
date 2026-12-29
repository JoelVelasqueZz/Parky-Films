/** Cancelar una compra: hasta cuándo se puede, qué se devuelve y cómo */
const orders = require('./orders.repository');
const holds = require('../holds/holds.repository');
const showtimes = require('../showtimes/showtimes.repository');
const points = require('../points/points.service');
const paypal = require('../checkout/paypal.client');
const { transaction } = require('../../shared/db');
const { getSettings } = require('../../shared/settings/settings.service');
const { conflict, notFound } = require('../../shared/errors');

const orderNotFound = () => notFound('Orden no encontrada', 'ORDER_NOT_FOUND');

/** Por qué no se puede cancelar, o null */
const reasonToReject = (order, minutes) => {
  if (order.estado === 'pendiente') return null;
  if (order.estado !== 'completada') return { code: 'ORDER_NOT_ACTIVE', message: 'Esta compra ya está cancelada' };
  if (order.usada) return { code: 'TICKET_USED', message: 'La entrada ya se usó: esta compra no se puede cancelar' };
  if (!order.limite) {
    return { code: 'BAR_ONLY', message: 'Las compras solo del bar no se pueden cancelar: no tienen una función de la que contar el tiempo' };
  }
  if (order.vencido) {
    return { code: 'TOO_LATE', message: `Solo se puede cancelar hasta ${minutes} minutos antes de la función` };
  }
  return null;
};

/**
 * Vuelven los puntos usados y se quitan los ganados. Si el saldo no alcanza para quitarlos,
 * lo que falta se resta del reembolso: 100 puntos = $1
 */
const calculate = (order, balance) => {
  // Una orden pendiente nunca se cobró
  if (order.estado === 'pendiente') return { pagado: 0, reembolso: 0, puntosDevueltos: 0, puntosRetirados: 0, puntosFaltantes: 0 };
  const available = balance + order.puntosUsados;
  const revoked = Math.min(order.puntosGanados, available);
  const missing = order.puntosGanados - revoked;
  return {
    pagado: order.total,
    reembolso: Math.max(0, Math.round(order.total * 100) - missing) / 100,
    puntosDevueltos: order.puntosUsados,
    puntosRetirados: revoked,
    puntosFaltantes: missing
  };
};

const findOwn = async (orderId, user, minutes, db) => {
  const order = await orders.findForCancellation(orderId, minutes, db);
  if (!order || (user.role !== 'admin' && order.usuarioId !== user.id)) throw orderNotFound();
  return order;
};

/** Lo que pasaría al cancelar, para mostrarlo antes de confirmar */
const preview = async (orderId, user) => {
  const { cancelacionMinutos } = await getSettings();
  const order = await findOwn(orderId, user, cancelacionMinutos);
  const rejection = reasonToReject(order, cancelacionMinutos);
  return {
    permitida: !rejection,
    motivo: rejection?.message ?? null,
    limite: order.limite,
    minutosAntes: cancelacionMinutos,
    metodoPago: order.metodoPago,
    ...calculate(order, (await points.getBalance(order.usuarioId)).puntosActuales)
  };
};

/** Pide el reembolso a PayPal. Si falla, queda pendiente y se reintenta */
const refund = async ({ id, reembolsoMonto, paypalCapturaId }) => {
  try {
    await paypal.refund(paypalCapturaId, reembolsoMonto, `d${id}`);
  } catch (error) {
    if (error.issue !== 'CAPTURE_FULLY_REFUNDED') throw error;
  }
  await orders.setRefundState(id, 'completado');
};

const cancel = async (orderId, user, expectedRefund) => {
  const { cancelacionMinutos } = await getSettings();
  const { usuarioId: ownerId, funciones } = await findOwn(orderId, user, cancelacionMinutos);

  const saved = await transaction(async (db) => {
    await holds.lockUser(ownerId, db);
    for (const showtimeId of [...funciones].sort()) await showtimes.lock(showtimeId, db);
    await orders.lock(orderId, db);
    const order = await findOwn(orderId, user, cancelacionMinutos, db);
    const rejection = reasonToReject(order, cancelacionMinutos);
    if (rejection) throw conflict(rejection.message, rejection.code);

    const result = calculate(order, (await points.getBalance(ownerId, db)).puntosActuales);
    if (expectedRefund !== undefined && Math.round(expectedRefund * 100) !== Math.round(result.reembolso * 100)) {
      throw conflict(`El reembolso cambió: ahora es de $${result.reembolso.toFixed(2)}. Revísalo antes de cancelar`, 'REFUND_CHANGED');
    }

    const detail = { orden_id: orderId };
    if (result.puntosDevueltos > 0) {
      await points.returnPoints(ownerId, result.puntosDevueltos, 'Puntos devueltos por una compra cancelada', detail, db);
    }
    if (result.puntosRetirados > 0) {
      await points.revokePoints(ownerId, result.puntosRetirados, 'Puntos ganados en una compra cancelada', detail, db);
    }
    await orders.freeSeats(orderId, db);
    // Solo un cobro real en PayPal se devuelve por PayPal; una tarjeta de prueba no movió dinero
    const byPayPal = Boolean(order.paypalCapturaId) && result.reembolso > 0;
    const state = result.reembolso === 0 ? null : byPayPal ? 'pendiente' : 'completado';
    await orders.markCancelled(orderId, result.reembolso, state, db);
    return { ...result, byPayPal, paypalCapturaId: order.paypalCapturaId };
  });

  if (saved.byPayPal) {
    await refund({ id: orderId, reembolsoMonto: saved.reembolso, paypalCapturaId: saved.paypalCapturaId }).catch((error) =>
      console.error('El reembolso quedó pendiente:', error.message)
    );
  }
  const { byPayPal, paypalCapturaId, ...result } = saved;
  return { id: orderId, estado: 'cancelada', reembolsoEstado: await orders.findRefundState(orderId), ...result };
};

/** Se ejecuta al arrancar y cada minuto. PayPal pudo haber devuelto el dinero aunque no contestara */
const retryRefunds = async () => {
  for (const order of await orders.findPendingRefunds()) {
    try {
      const { refunded } = await paypal.getOrder(order.paypalOrdenId);
      if (refunded) await orders.setRefundState(order.id, 'completado');
      else await refund(order);
    } catch (error) {
      console.error('Un reembolso sigue pendiente:', error.message);
    }
  }
};

module.exports = { preview, cancel, retryRefunds };
