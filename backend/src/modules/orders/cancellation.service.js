/** Cancelar una compra: hasta cuándo se puede, qué se devuelve y cómo. La cancela quien compró o el cine */
const orders = require('./orders.repository');
const changes = require('./changes.repository');
const notices = require('./notices.service');
const holds = require('../holds/holds.repository');
const showtimes = require('../showtimes/showtimes.repository');
const points = require('../points/points.service');
const paypal = require('../checkout/paypal.client');
const { transaction } = require('../../shared/db');
const { getSettings } = require('../../shared/settings/settings.service');
const { conflict, notFound } = require('../../shared/errors');

const orderNotFound = () => notFound('Orden no encontrada', 'ORDER_NOT_FOUND');
const noChange = () => conflict('Esta compra no tiene un cambio de horario por responder', 'NO_CHANGE');

/** Por qué no se puede cancelar, o null */
const reasonToReject = (order, minutes) => {
  if (order.estado === 'pendiente') return null;
  if (order.estado !== 'completada') return { code: 'ORDER_NOT_ACTIVE', message: 'Esta compra ya está cancelada' };
  // El cine canceló la función: se devuelve aunque todavía no le haya tocado el turno del reembolso
  if (order.funcionCancelada) return null;
  if (order.usada) return { code: 'TICKET_USED', message: 'La entrada ya se usó: esta compra no se puede cancelar' };
  // Si el cine movió la función, se puede pedir el reembolso hasta que empiece
  if (order.cambioPendiente) return order.empezada ? { code: 'TOO_LATE', message: 'La función ya empezó' } : null;
  if (['preparando', 'listo', 'entregado'].includes(order.barEstado)) {
    return { code: 'BAR_IN_PROGRESS', message: 'El bar ya está con tu pedido: la compra no se puede cancelar' };
  }
  if (order.barEstado === 'no_retirado') {
    return { code: 'NOT_PICKED_UP', message: 'El pedido no se retiró: ya no se devuelve' };
  }
  // Un pedido solo del bar se cancela mientras nadie lo prepare
  if (!order.limite) {
    return order.barEstado === 'pagado' ? null : { code: 'BAR_ONLY', message: 'Este pedido del bar ya no se puede cancelar' };
  }
  if (order.vencido) {
    return { code: 'TOO_LATE', message: `Solo se puede cancelar hasta ${minutes} minutos antes de la función` };
  }
  return null;
};

/** La parte de la compra que se devuelve: si el cine cancela, los snacks ya entregados se quedan cobrados */
const refundedShare = (order, byCinema) =>
  byCinema && order.barEstado === 'entregado' && order.subtotal > 0 ? (order.subtotal - order.barSubtotal) / order.subtotal : 1;

/**
 * Vuelven los puntos usados y se quitan los ganados. Si cancela quien compró y el saldo no alcanza para quitarlos,
 * lo que falta se resta del reembolso: 100 puntos = $1. Si cancela el cine, del dinero no se resta nada
 */
const calculate = (order, balance, byCinema) => {
  // Una orden pendiente nunca se cobró
  if (order.estado === 'pendiente') return { pagado: 0, reembolso: 0, puntosDevueltos: 0, puntosRetirados: 0, puntosFaltantes: 0, valorFaltantes: 0 };
  const share = refundedShare(order, byCinema);
  const returned = Math.ceil(order.puntosUsados * share);
  const earned = Math.floor(order.puntosGanados * share);
  const revoked = Math.min(earned, byCinema ? balance : balance + returned);
  const missing = byCinema ? 0 : earned - revoked;
  return {
    pagado: order.total,
    reembolso: Math.max(0, Math.round(order.total * 100 * share) - missing) / 100,
    puntosDevueltos: returned,
    puntosRetirados: revoked,
    puntosFaltantes: missing,
    valorFaltantes: points.pointsValue(missing)
  };
};

/** Manda lo que decidió el cine: canceló la función o movió su horario */
const isByCinema = (order) => order.funcionCancelada || order.cambioPendiente;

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
    ...calculate(order, (await points.getBalance(order.usuarioId)).puntosActuales, isByCinema(order))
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

/** Bloquea, siempre en este orden, a la persona, sus funciones y la compra */
const lockAll = async (orderId, { usuarioId, funciones }, db) => {
  await holds.lockUser(usuarioId, db);
  for (const showtimeId of [...funciones].sort()) await showtimes.lock(showtimeId, db);
  await orders.lock(orderId, db);
};

/** Devuelve puntos y asientos, anula el pedido del bar que no se entregó y marca la compra. Con todo bloqueado */
const revert = async (order, byCinema, db) => {
  const ownerId = order.usuarioId;
  const result = calculate(order, (await points.getBalance(ownerId, db)).puntosActuales, byCinema);
  const detail = { orden_id: order.id };
  // Primero vuelven los usados: los ganados pueden salir de ellos
  if (result.puntosDevueltos > 0) {
    await points.returnPoints(ownerId, result.puntosDevueltos, 'Puntos devueltos por una compra cancelada', detail, db);
  }
  if (result.puntosRetirados > 0) {
    await points.revokePoints(ownerId, result.puntosRetirados, 'Puntos ganados en una compra cancelada', detail, db);
  }
  await orders.freeSeats(order.id, db);
  await orders.cancelBarOrder(order.id, db);
  await changes.answer(order.id, 'reembolsado', db);
  // Solo un cobro real en PayPal se devuelve por PayPal; una tarjeta de prueba no movió dinero
  const byPayPal = Boolean(order.paypalCapturaId) && result.reembolso > 0;
  const state = result.reembolso === 0 ? null : byPayPal ? 'pendiente' : 'completado';
  await orders.markCancelled(order.id, result.reembolso, state, byCinema, db);
  return { ...result, byPayPal, paypalCapturaId: order.paypalCapturaId };
};

/** Con la compra ya cancelada: pide el dinero a PayPal, si hace falta */
const payBack = async (orderId, saved) => {
  if (!saved.byPayPal) return;
  await refund({ id: orderId, reembolsoMonto: saved.reembolso, paypalCapturaId: saved.paypalCapturaId }).catch((error) =>
    console.error('El reembolso quedó pendiente:', error.message)
  );
};

/** `onlyChange`: solo si es la respuesta a un cambio de horario */
const cancel = async (orderId, user, expectedRefund, { onlyChange = false } = {}) => {
  const { cancelacionMinutos } = await getSettings();
  const found = await findOwn(orderId, user, cancelacionMinutos);

  const saved = await transaction(async (db) => {
    await lockAll(orderId, found, db);
    const order = await findOwn(orderId, user, cancelacionMinutos, db);
    if (onlyChange && (!order.cambioPendiente || order.estado !== 'completada')) throw noChange();
    const rejection = reasonToReject(order, cancelacionMinutos);
    if (rejection) throw conflict(rejection.message, rejection.code);

    const byCinema = isByCinema(order);
    const expected = calculate(order, (await points.getBalance(order.usuarioId, db)).puntosActuales, byCinema).reembolso;
    if (expectedRefund !== undefined && Math.round(expectedRefund * 100) !== Math.round(expected * 100)) {
      throw conflict(`El reembolso cambió: ahora es de $${expected.toFixed(2)}. Revísalo antes de cancelar`, 'REFUND_CHANGED');
    }
    const result = await revert(order, byCinema, db);
    // Se adelantó a la tarea que reembolsa: el correo de la cancelación sale igual
    if (order.funcionCancelada) await changes.addNotice(orderId, 'cancelacion', 0, db);
    return result;
  });

  await payBack(orderId, saved);
  notices.sendPending(orderId).catch((error) => console.error('No se pudieron enviar avisos:', error.message));
  const { byPayPal, paypalCapturaId, ...result } = saved;
  return { id: orderId, estado: 'cancelada', reembolsoEstado: await orders.findRefundState(orderId), ...result };
};

/** La función se canceló: se devuelve la compra entera, menos lo que el bar ya entregó, y se avisa */
const cancelByCinema = async (orderId) => {
  const found = await orders.findForCancellation(orderId, 0);
  const saved = await transaction(async (db) => {
    await lockAll(orderId, found, db);
    const order = await orders.findForCancellation(orderId, 0, db);
    // Ya la cancelaron: quien compró u otra pasada de esta tarea
    if (!['completada', 'pendiente'].includes(order.estado)) return null;
    const result = await revert(order, true, db);
    await changes.addNotice(orderId, 'cancelacion', 0, db);
    return result;
  });
  if (saved) await payBack(orderId, saved);
  return Boolean(saved);
};

/**
 * Reembolsa las compras de las funciones canceladas, cada una en su transacción. Si algo se corta,
 * la tarea de cada minuto sigue donde quedó
 */
const refundCancelled = async (showtimeId = null) => {
  const pending = await changes.findToRefund(showtimeId);
  let done = 0;
  for (const { id } of pending) {
    try {
      if (await cancelByCinema(id)) done++;
    } catch (error) {
      console.error('Una compra de una función cancelada sigue sin reembolsar:', error.message);
    }
  }
  if (done > 0) notices.sendPending().catch((error) => console.error('No se pudieron enviar avisos:', error.message));
  return { compras: pending.length, reembolsadas: done };
};

/** Quien compró responde a un cambio de horario. Solo su dueño: ni un administrador decide por él */
const respond = async (orderId, user, response) => {
  const found = await orders.findForCancellation(orderId, 0);
  if (!found || found.usuarioId !== user.id) throw orderNotFound();
  if (response === 'reembolso') return cancel(orderId, user, undefined, { onlyChange: true });

  await transaction(async (db) => {
    await lockAll(orderId, found, db);
    const order = await orders.findForCancellation(orderId, 0, db);
    if (!order.cambioPendiente || order.estado !== 'completada') throw noChange();
    await changes.answer(orderId, 'aceptado', db);
  });
  return { id: orderId, respuesta: 'aceptado' };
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

module.exports = { preview, cancel, respond, refundCancelled, retryRefunds };
