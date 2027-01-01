/**
 * Intentos de pago. Cada uno lleva una clave que crea quien compra, y pasa por tres pasos:
 *   1. begin: en una transacción comprueba y calcula todo, aparta los puntos y marca el intento «en_proceso»
 *   2. el cobro, fuera de la transacción
 *   3. complete o reject: en otra transacción registra la compra, o devuelve los puntos y la reserva
 * Repetir una clave devuelve lo que pasó con ella. Si el servidor se detiene a mitad, reconcile lo resuelve después
 */
const { createHash } = require('crypto');
const payments = require('./payments.repository');
const paypal = require('./paypal.client');
const testCards = require('./test-cards');
const { quote, holdExpired, BILLING_LIMIT } = require('./quote.service');
const sales = require('./sales.service');
const changes = require('../orders/changes.repository');
const notices = require('../orders/notices.service');
const holds = require('../holds/holds.repository');
const { lockShowtimeOnSale } = require('../holds/holds.service');
const showtimes = require('../showtimes/showtimes.repository');
const points = require('../points/points.service');
const bar = require('../bar/bar.repository');
const account = require('../account/account.repository');
const { VERSION } = require('../legal/legal.texts');
const mailer = require('../../shared/email/mailer');
const { transaction } = require('../../shared/db');
const { getSettings } = require('../../shared/settings/settings.service');
const { ApiError, badRequest, conflict, notFound } = require('../../shared/errors');

const fingerprintOf = (request) => createHash('sha256').update(JSON.stringify(request)).digest('hex');

/** Lo que se cobra y a nombre de quién. `extra`: día de retiro, datos de factura y tarjeta guardada */
const purchaseOf = (quoted, client, { retiro, facturacion, tarjetaGuardada } = {}) => ({
  cliente: client,
  ...(retiro && { retiro }),
  ...(facturacion && { facturacion }),
  ...(tarjetaGuardada && { tarjetaGuardada }),
  funcion: quoted.funcion,
  entradas: quoted.entradas,
  productos: quoted.productos,
  promociones: quoted.promociones,
  subtotal: quoted.subtotal,
  cargoServicio: quoted.cargoServicio,
  impuestos: quoted.impuestos,
  puntos: { usados: quoted.puntos.usados, descuento: quoted.puntos.descuento, porGanar: quoted.puntos.porGanar },
  total: quoted.total
});

/** Lo que ve quien compra sobre su intento */
const present = (payment) => ({
  clave: payment.clave,
  estado: payment.estado,
  metodo: payment.metodo,
  total: payment.total,
  motivo: payment.motivo,
  ordenId: payment.ordenId,
  paypalOrdenId: payment.paypalOrdenId,
  puntosUsados: payment.puntos,
  puntosGanados: payment.estado === 'aprobado' ? payment.compra.puntos.porGanar : 0,
  // A dónde va el comprobante
  correo: payment.estado === 'aprobado' && mailer.isConfigured() ? (payment.compra.cliente?.email ?? null) : null
});

const find = async (userId, key) => {
  const payment = await payments.findByKey(userId, key);
  if (!payment) throw notFound('No hay ningún pago con esa clave', 'PAYMENT_NOT_FOUND');
  return payment;
};

/** Bloquea, siempre en este orden, a la persona, la función y el intento */
const lockAll = async (userId, key, db) => {
  await holds.lockUser(userId, db);
  const payment = await payments.findByKey(userId, key, db);
  if (payment?.compra.funcion) await showtimes.lock(payment.compra.funcion.id, db);
  return payment && payments.lock(payment.id, db);
};

// ==================== PASO 3: RESULTADO ====================

/** Registra la compra de un pago cobrado y manda el comprobante. Si ya estaba registrada, no hace nada */
const complete = async (userId, key, capture = null) => {
  const sale = await transaction(async (db) => {
    const payment = await lockAll(userId, key, db);
    if (payment.estado !== 'en_proceso') return null;
    const { orderId } = await sales.register(payment, capture, db);
    await changes.addNotice(orderId, 'compra', 0, db);
    if (payment.reservaId) await holds.finish(payment.reservaId, 'pagada', db);
    await payments.update(payment.id, { state: 'aprobado', orderId, paypalCaptureId: capture?.id ?? null, reason: null }, db);
    return { orderId };
  });
  if (!sale) return;
  // Nadie espera al correo. Si falla, la tarea de cada minuto lo reintenta
  notices.sendPending(sale.orderId).catch((error) => console.error('No se pudo enviar el comprobante:', error.code || error.name));
};

/** No se cobró: vuelven los puntos, y la reserva sigue hasta su hora */
const reject = (userId, key, state, reason, extra = {}) =>
  transaction(async (db) => {
    const payment = await lockAll(userId, key, db);
    if (!['en_proceso', 'esperando'].includes(payment.estado)) return;
    if (payment.estado === 'en_proceso') {
      if (payment.puntos > 0) {
        await points.returnPoints(userId, payment.puntos, 'Puntos devueltos: el pago no se completó', { pago_id: payment.id }, db);
      }
      if (payment.reservaId) await holds.setState(payment.reservaId, 'activa', db);
      for (const [productId, quantity] of unitsOf(payment.compra.productos)) await bar.returnStock(productId, quantity, db);
    }
    await payments.update(payment.id, { state, reason, ...extra }, db);
  });

// ==================== PASO 1: COMPROBAR Y APARTAR ====================

/** Unidades de cada producto, siempre en el mismo orden para que dos cobros no se esperen entre sí */
const unitsOf = (lines) => {
  const units = new Map();
  for (const line of lines) units.set(line.productoId, (units.get(line.productoId) ?? 0) + line.cantidad);
  return [...units].sort(([a], [b]) => a - b);
};

/** Aparta los puntos, la reserva y las unidades del bar mientras se cobra */
const setAside = async (userId, { id, holdId, points: used, products }, db) => {
  for (const [productId, quantity] of unitsOf(products)) {
    if (!(await bar.takeStock(productId, quantity, db))) {
      throw conflict('Un producto del bar se acaba de agotar. Revisa tu carrito', 'PRODUCT_UNAVAILABLE');
    }
  }
  if (used > 0) await points.usePoints(userId, used, 'Descuento en una compra', { pago_id: id }, db);
  if (holdId) await holds.setState(holdId, 'en_pago', db);
};

/** Bloquea la función de la reserva y calcula el precio con lo que hay ahora en la base */
const quoteLocked = async (userId, request, db) => {
  if (request.reservaId) {
    const hold = await holds.findById(request.reservaId);
    if (!hold || hold.usuarioId !== userId) throw holdExpired();
    await lockShowtimeOnSale(hold.funcionId, db);
    await holds.findById(request.reservaId, db);
  }
  return quote(userId, request, db);
};

const begin = (userId, key, request, expectedTotal, card) =>
  transaction(async (db) => {
    await holds.lockUser(userId, db);
    // La misma clave pudo llegar dos veces a la vez: la segunda espera aquí y encuentra a la primera
    const existing = await payments.findByKey(userId, key, db);
    if (existing) return { created: false };
    if (!(await account.hasAccepted(userId, VERSION, db))) {
      throw conflict('Antes de comprar, acepta los términos y la política de privacidad', 'TERMS_REQUIRED');
    }

    const quoted = await quoteLocked(userId, request, db);
    if (expectedTotal !== undefined && Math.round(expectedTotal * 100) !== Math.round(quoted.total * 100)) {
      throw conflict(`El precio cambió: ahora el total es $${quoted.total.toFixed(2)}. Revísalo antes de pagar`, 'PRICE_CHANGED');
    }
    if (quoted.total === 0 && request.metodo !== 'puntos') {
      throw badRequest('Tus puntos cubren toda la compra: no hace falta otro método de pago', 'POINTS_ONLY');
    }
    if (quoted.total > 0 && request.metodo === 'puntos') {
      throw badRequest('Tus puntos no cubren toda la compra: elige cómo pagar el resto', 'POINTS_NOT_ENOUGH');
    }

    if (quoted.total > BILLING_LIMIT && !request.facturacion) {
      throw badRequest(`Las compras de más de $${BILLING_LIMIT} necesitan tus datos de facturación`, 'BILLING_REQUIRED');
    }

    const waits = request.metodo === 'paypal';
    const { id } = await payments.create(
      {
        userId,
        key,
        fingerprint: fingerprintOf(request),
        holdId: request.reservaId,
        method: request.metodo,
        state: waits ? 'esperando' : 'en_proceso',
        total: quoted.total,
        points: request.puntos,
        purchase: purchaseOf(quoted, request.cliente, { ...request, tarjetaGuardada: card })
      },
      db
    );
    // Con PayPal nada se aparta hasta que la persona aprueba el pago
    if (!waits) await setAside(userId, { id, holdId: request.reservaId, points: request.puntos, products: quoted.productos }, db);
    return { created: true };
  });

// ==================== PASO 2: COBRAR ====================

const openPayPalOrder = async (userId, payment) => {
  try {
    const paypalOrderId = await paypal.createOrder({
      paymentId: payment.id,
      total: payment.total,
      description: payment.compra.funcion?.peliculaTitulo?.slice(0, 120) ?? 'Compra en el bar'
    });
    await payments.update(payment.id, { paypalOrderId });
  } catch (error) {
    console.error('No se pudo crear la orden de PayPal:', error.message);
    await reject(userId, payment.clave, 'rechazado', 'PayPal no está disponible en este momento. No se hizo ningún cobro.');
  }
};

const payByCard = async (userId, key, card) => {
  const result = await testCards.charge(card);
  if (result.approved) await complete(userId, key);
  else await reject(userId, key, result.state, result.reason);
};

/** La tarjeta propia con la que se paga: la de otra persona es como si no existiera */
const savedCard = async (userId, id) => {
  const card = await account.findCard(userId, id);
  if (!card) throw notFound('Tarjeta no encontrada', 'CARD_NOT_FOUND');
  if (card.vencida) throw badRequest('Esa tarjeta ya venció', 'CARD_EXPIRED');
  return { marca: card.marca, ultimos4: card.ultimos4 };
};

/** `request`: { metodo, tarjeta, reservaId, productos, puntos, cliente }, ya validado y sin nada más */
const pay = async (userId, key, request, expectedTotal) => {
  if (request.metodo === 'paypal' && !paypal.isEnabled()) {
    throw badRequest('PayPal no está disponible', 'PAYPAL_NOT_CONFIGURED');
  }
  await getSettings(); // queda en la caché: la transacción no necesita otra conexión
  const card = request.tarjetaId ? await savedCard(userId, request.tarjetaId) : null;

  const { created } = await begin(userId, key, request, expectedTotal, card);
  let payment = await payments.findByKey(userId, key);
  if (payment.huella !== fingerprintOf(request)) {
    throw conflict('Esa clave ya se usó para otra compra', 'PAYMENT_KEY_REUSED');
  }

  if (payment.estado === 'esperando' && !payment.paypalOrdenId) await openPayPalOrder(userId, payment);
  // Ni los puntos ni el PayPal simulado consultan a nadie: se aprueban siempre
  else if (created && ['puntos', 'paypal_demo'].includes(request.metodo)) await complete(userId, key);
  // Una tarjeta guardada es de prueba: siempre se aprueba
  else if (created && request.metodo === 'tarjeta') await payByCard(userId, key, card ? 'aprobada' : request.tarjeta);

  payment = await payments.findByKey(userId, key);
  return { created, payment: present(payment) };
};

// ==================== PAYPAL ====================

/** Lo que PayPal cobró tiene que ser exactamente lo que calculó el servidor */
const settle = async (userId, payment, { orderStatus, capture }) => {
  if (capture?.status === 'COMPLETED') {
    if (capture.currency !== 'USD' || capture.amount !== payment.total) {
      return giveBack(userId, payment, capture, 'El monto cobrado no coincide con la compra. Se devolvió el pago.');
    }
    return complete(userId, payment.clave, capture).catch((error) => {
      // Un choque con los datos no se arregla repitiendo: se devuelve el dinero. Lo demás se reintenta después
      if (!error.code?.startsWith?.('23')) throw error;
      console.error('Un pago cobrado no se pudo registrar y se devuelve:', error.code);
      return giveBack(userId, payment, capture, 'No se pudo completar la compra y se devolvió el pago.');
    });
  }
  // PayPal todavía revisa el cobro: el intento sigue en proceso
  if (capture?.status === 'PENDING') return undefined;
  if (capture?.status === 'REFUNDED') {
    return reject(userId, payment.clave, 'cancelado', 'La compra no se completó y PayPal devolvió el pago.', { paypalCaptureId: capture.id });
  }
  if (capture) return reject(userId, payment.clave, 'rechazado', 'PayPal rechazó el pago. No se hizo ningún cobro.');
  if (orderStatus === 'COMPLETED') return undefined;
  return reject(userId, payment.clave, 'sin_respuesta', 'PayPal no llegó a cobrar. Puedes intentarlo otra vez.');
};

const giveBack = async (userId, payment, capture, reason) => {
  await paypal.refund(capture.id, capture.amount, `r${payment.id}`);
  await reject(userId, payment.clave, 'cancelado', reason, { paypalCaptureId: capture.id });
};

/** Antes de cobrar, la compra tiene que seguir siendo la que se aprobó y la reserva, estar vigente */
const beginCapture = (userId, key) =>
  transaction(async (db) => {
    const payment = await lockAll(userId, key, db);
    if (payment.estado !== 'esperando') return;

    const request = {
      reservaId: payment.reservaId,
      productos: payment.compra.productos.map((line) => ({
        productoId: line.productoId,
        cantidad: line.cantidad,
        tamanoId: line.tamano?.id ?? null,
        extrasIds: line.extras.map((extra) => extra.id),
        notas: line.notas
      })),
      puntos: payment.puntos,
      retiro: payment.compra.retiro
    };
    // Una compra que tenía asientos no se cobra sin su reserva
    if (payment.compra.funcion && !payment.reservaId) throw holdExpired();
    const now = purchaseOf(await quoteLocked(userId, request, db), payment.compra.cliente, payment.compra);
    if (JSON.stringify(sorted(now)) !== JSON.stringify(sorted(payment.compra))) {
      throw conflict('Tu compra cambió después de abrir PayPal. No se hizo ningún cobro: vuelve a pagar', 'PURCHASE_CHANGED');
    }
    await setAside(userId, { id: payment.id, holdId: payment.reservaId, points: payment.puntos, products: payment.compra.productos }, db);
    await payments.update(payment.id, { state: 'en_proceso' }, db);
  });

/** jsonb no guarda el orden de las claves */
const sorted = (value) => {
  if (Array.isArray(value)) return value.map(sorted);
  if (value === null || typeof value !== 'object') return value ?? null;
  return Object.fromEntries(
    Object.keys(value)
      .sort()
      .map((key) => [key, sorted(value[key])])
  );
};

const REJECTED_ISSUES = {
  INSTRUMENT_DECLINED: 'PayPal rechazó la forma de pago elegida. No se hizo ningún cobro.',
  ORDER_NOT_APPROVED: 'El pago no se aprobó en PayPal. No se hizo ningún cobro.'
};

const charge = async (payment) => {
  let result;
  try {
    result = await paypal.captureOrder(payment.paypalOrdenId, payment.id);
  } catch (error) {
    if (error.issue === 'ORDER_ALREADY_CAPTURED') return resolve(payment);
    if (error.unknown) throw error;
    const reason = REJECTED_ISSUES[error.issue] ?? 'PayPal no pudo cobrar. No se hizo ningún cobro.';
    return reject(payment.usuarioId, payment.clave, 'rechazado', reason);
  }
  return settle(payment.usuarioId, payment, result);
};

/** Cobra una orden que la persona aprobó en PayPal */
const capture = async (userId, key) => {
  const payment = await find(userId, key);
  if (payment.metodo !== 'paypal') throw badRequest('Ese pago no es de PayPal', 'NOT_PAYPAL');
  if (payment.estado === 'esperando') {
    if (!payment.paypalOrdenId) throw conflict('Ese pago todavía no tiene una orden de PayPal', 'PAYPAL_NOT_READY');
    await getSettings();
    try {
      await beginCapture(userId, key);
    } catch (error) {
      if (error instanceof ApiError) await reject(userId, key, 'cancelado', error.message);
      throw error;
    }

    const current = await payments.findByKey(userId, key);
    // Si algo falla aquí el cobro pudo haberse hecho: el intento sigue en proceso y reconcile lo aclara
    await charge(current).catch((error) => console.error('Error al cobrar con PayPal:', error.message));
  }
  return present(await find(userId, key));
};

/** Abandona un pago de PayPal que no se llegó a cobrar */
const cancel = async (userId, key) => {
  const payment = await find(userId, key);
  if (payment.estado === 'esperando') {
    await transaction(async (db) => {
      const locked = await lockAll(userId, key, db);
      if (locked.estado === 'esperando') {
        await payments.update(locked.id, { state: 'cancelado', reason: 'Cancelaste el pago en PayPal. No se hizo ningún cobro.' }, db);
      }
    });
  }
  return present(await find(userId, key));
};

// ==================== INTENTOS SIN RESOLVER ====================

/** Averigua qué pasó con un cobro que quedó a medias y lo termina */
const resolve = async (payment) => {
  if (payment.metodo === 'paypal') return settle(payment.usuarioId, payment, await paypal.getOrder(payment.paypalOrdenId));
  if (payment.metodo === 'puntos') return complete(payment.usuarioId, payment.clave);
  return reject(payment.usuarioId, payment.clave, 'sin_respuesta', 'El pago se interrumpió. No se hizo ningún cobro: puedes intentarlo otra vez.');
};

const status = async (userId, key) => {
  const payment = await find(userId, key);
  if (payment.estado === 'en_proceso' && payment.atascado) {
    await resolve(payment).catch((error) => console.error('No se pudo resolver un pago:', error.message));
    return present(await find(userId, key));
  }
  return present(payment);
};

/** Se ejecuta al arrancar y cada minuto */
const reconcile = async () => {
  for (const payment of await payments.findStuck()) {
    await resolve(payment).catch((error) => console.error('No se pudo resolver un pago:', error.message));
  }
};

module.exports = { pay, status, capture, cancel, reconcile };
