/** Programar funciones: sin cruces de sala y sin mover a escondidas lo que ya se vendió */
const showtimes = require('./showtimes.repository');
const { createSeats, sameLayout } = require('./seats.service');
const movies = require('../movies/movies.repository');
const changes = require('../orders/changes.repository');
const notices = require('../orders/notices.service');
const cancellation = require('../orders/cancellation.service');
const { findActive } = require('../promotions/promotions.service');
const { cheapDayPercent, weekdayOf } = require('../promotions/promotions.rules');
const { transaction } = require('../../shared/db');
const { getSettings } = require('../../shared/settings/settings.service');
const { badRequest, notFound, conflict } = require('../../shared/errors');

// Cambiar cualquiera de estos cambia lo que compró la gente
const SOLD_FIELDS = ['fecha', 'hora', 'sala', 'formato', 'idioma'];

/** Bloquea la sala hasta el final de la transacción y rechaza el horario si se cruza con otra función */
const ensureRoomFree = async ({ sala, fecha, hora, peliculaId, exceptId }, { limpiezaMinutos }, db) => {
  await showtimes.lockRoom(sala, db);
  const other = await showtimes.findOverlap({ sala, fecha, hora, peliculaId, exceptId }, limpiezaMinutos, db);
  if (!other) return;
  throw conflict(
    `La sala está ocupada: «${other.titulo}» empieza a las ${other.hora} del ${other.fecha}. ` +
      `Entre funciones hay ${limpiezaMinutos} minutos de limpieza`,
    'ROOM_BUSY'
  );
};

const create = async (data) => {
  if (!(await movies.findById(data.peliculaId))) throw notFound('Película no encontrada');
  if (await showtimes.isPast(data.fecha, data.hora)) throw badRequest('La función debe programarse en una fecha y hora futuras');
  const settings = await getSettings();
  return transaction(async (db) => {
    await ensureRoomFree(data, settings, db);
    return showtimes.create(data, db);
  });
};

const hasSales = () =>
  conflict('Esta función tiene entradas vendidas: usa «Reprogramar» o «Cancelar función» para avisar a quienes compraron', 'HAS_SALES');

/** La función con los cambios encima. Lo que no llega se queda como está */
const withChanges = (current, changes) => {
  const next = { ...current };
  for (const field of showtimes.FIELDS) if (changes[field] !== undefined) next[field] = changes[field];
  next.hora = next.hora.slice(0, 5);
  return next;
};

const update = async (id, changes) => {
  if (!showtimes.FIELDS.some((field) => changes[field] !== undefined)) {
    throw badRequest('No se proporcionaron campos para actualizar');
  }
  const settings = await getSettings();
  return transaction(async (db) => {
    const current = await showtimes.lock(id, db);
    if (!current) throw notFound('Función no encontrada');
    if (current.estado === 'cancelada') throw alreadyCancelled();

    const next = withChanges(current, changes);
    const moved = SOLD_FIELDS.some((field) => next[field] !== current[field]);
    const hidden = current.activo && !next.activo;
    if ((moved || hidden) && (await showtimes.hasSales(id, db))) throw hasSales();
    const newTime = next.fecha !== current.fecha || next.hora !== current.hora;
    if (newTime && (await showtimes.isPast(next.fecha, next.hora, db))) {
      throw badRequest('La función debe moverse a una fecha y hora futuras');
    }
    if (next.activo && (moved || !current.activo)) {
      await ensureRoomFree({ ...next, exceptId: id }, settings, db);
    }

    const { precio, asientosDisponibles } = changes;
    const hasSeats = (await showtimes.countSeats(id, db)) > 0;
    const resize = hasSeats && asientosDisponibles !== undefined && Number(asientosDisponibles) !== current.asientosLibres;
    if (resize && (await showtimes.hasTakenSeats(id, db))) {
      throw conflict('La función ya tiene entradas vendidas o reservadas: no se puede cambiar la cantidad de asientos', 'SEATS_TAKEN');
    }

    // Quien estaba eligiendo asientos para el horario anterior vuelve a empezar
    if (moved || hidden) await showtimes.releaseHolds(id, db);
    const saved = await showtimes.update(id, changes, db);
    if (resize) {
      await showtimes.removeSeats(id, db);
      await createSeats(saved, db);
    } else if (hasSeats && precio !== undefined && Number(precio) !== current.precio) {
      await showtimes.repriceSeats(id, precio, settings.precioVipMultiplicador, db);
    }
    return saved;
  });
};

/** La función no se borra: queda inactiva. Con entradas vendidas, ni eso */
const remove = (id) =>
  transaction(async (db) => {
    if (!(await showtimes.lock(id, db))) throw notFound('Función no encontrada');
    if (await showtimes.hasSales(id, db)) throw hasSales();
    await showtimes.releaseHolds(id, db);
    return showtimes.deactivate(id, db);
  });

const PRICE_SETTING = { '2D': 'precio2d', '3D': 'precio3d', IMAX: 'precioImax', '4DX': 'precio4dx', ScreenX: 'precioScreenx' };

/** Precio que se propone al crear una función: el del formato. `descuento` es lo que la promoción rebaja sola al pagar */
const priceFor = async (fecha, formato) => {
  const settings = await getSettings();
  const base = settings[PRICE_SETTING[formato]];
  const applies = formato === '2D' && weekdayOf(fecha) === settings.diaBarato && (await findActive()).has('martes_cine');
  return { base, descuento: applies ? cheapDayPercent(settings) : 0, precio: base };
};

const alreadyCancelled = () => conflict('Esta función está cancelada: ya no se cambia', 'ALREADY_CANCELLED');

/** La función bloqueada, siempre que se pueda cancelar o mover ahora */
const lockForChange = async (id, db) => {
  const current = await showtimes.lock(id, db);
  if (!current) throw notFound('Función no encontrada');
  if (current.estado === 'cancelada') throw alreadyCancelled();
  if (await showtimes.hasPaymentInProgress(id, db)) {
    throw conflict('Hay un pago en curso para esta función: vuelve a intentarlo en un minuto', 'PAYMENT_IN_PROGRESS');
  }
  return current;
};

/** Deja de venderse y cada compra se reembolsa. La función no se borra */
const cancel = async (id, reason) => {
  await transaction(async (db) => {
    await lockForChange(id, db);
    if (await showtimes.hasFinished(id, db)) throw conflict('Esta función ya terminó', 'SHOWTIME_FINISHED');
    await showtimes.markCancelled(id, reason, db);
    await showtimes.releaseHolds(id, db);
  });
  return cancellation.refundCancelled(id);
};

/** Cambia la fecha, la hora o la sala de una función vendida. Cada compra decide si le sirve */
const reschedule = async (id, { fecha, hora, sala, motivo }, admin) => {
  const settings = await getSettings();
  const compras = await transaction(async (db) => {
    const current = await lockForChange(id, db);
    const before = { fecha: current.fecha, hora: current.hora.slice(0, 5), sala: current.sala };
    const after = { fecha, hora, sala: sala || current.sala };
    if (await showtimes.isPast(before.fecha, before.hora, db)) throw conflict('Esta función ya empezó', 'SHOWTIME_STARTED');
    if (await showtimes.isPast(after.fecha, after.hora, db)) throw badRequest('La función debe moverse a una fecha y hora futuras');
    if (after.fecha === before.fecha && after.hora === before.hora && after.sala === before.sala) {
      throw badRequest('Elige otra fecha, otra hora u otra sala');
    }
    if (after.sala !== before.sala && !sameLayout(before.sala, after.sala) && (await showtimes.hasSales(id, db))) {
      throw conflict('Esa sala tiene otro plano de asientos: no se pueden conservar las butacas vendidas', 'DIFFERENT_LAYOUT');
    }
    // Quien ya entró perdería la función nueva y no podría pedir el reembolso
    if (await showtimes.hasEntries(id, db)) {
      throw conflict('Ya entró gente a esta función: no se puede mover', 'TICKETS_USED');
    }
    await ensureRoomFree({ ...after, peliculaId: current.peliculaId, exceptId: id }, settings, db);
    await showtimes.releaseHolds(id, db);
    await showtimes.update(id, after, db);
    return changes.addChange({ showtimeId: id, before, after, reason: motivo, adminId: admin.id }, db);
  });
  notices.sendPending().catch((error) => console.error('No se pudieron enviar avisos:', error.message));
  return { compras };
};

module.exports = { create, update, remove, cancel, reschedule, priceFor, ensureRoomFree };
