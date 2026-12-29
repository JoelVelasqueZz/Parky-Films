/** Reserva de asientos: los aparta por unos minutos, con la hora de la base, mientras se paga */
const holds = require('./holds.repository');
const showtimes = require('../showtimes/showtimes.repository');
const { ticketCents } = require('./tickets');
const { SOLO_ADULTOS } = require('../showtimes/catalog');
const { transaction } = require('../../shared/db');
const { getSettings } = require('../../shared/settings/settings.service');
const { badRequest, conflict, notFound } = require('../../shared/errors');

const paymentInProgress = () => conflict('Hay un pago en proceso con tus asientos. Espera a que termine', 'PAYMENT_IN_PROGRESS');

/** La función a la venta, bloqueada; si no se puede vender, el motivo */
const lockShowtimeOnSale = async (showtimeId, db) => {
  const showtime = await showtimes.findActive(showtimeId, db);
  if (!showtime) throw conflict('Esta función ya no está a la venta', 'SHOWTIME_UNAVAILABLE');
  if (showtime.empezada) throw conflict('Esta función ya empezó', 'SHOWTIME_STARTED');
  return showtime;
};

/** Lo que ve el cliente: cada entrada con lo que cuesta según su tipo */
const present = (hold, settings) => ({
  id: hold.id,
  estado: hold.estado,
  vence: hold.vence,
  horaServidor: hold.horaServidor,
  funcion: hold.funcion,
  asientos: hold.asientos.map(({ precioAsiento, ...seat }) => ({
    ...seat,
    precio: ticketCents(precioAsiento, seat.tipoEntrada, settings) / 100
  }))
});

/** Aparta todos los asientos o ninguno. Cambiar los asientos de la misma función no reinicia el tiempo */
const hold = async (userId, showtimeId, seats) => {
  const settings = await getSettings();
  if (seats.length > settings.compraMaxEntradas) {
    throw badRequest(`Puedes elegir hasta ${settings.compraMaxEntradas} asientos por compra`, 'TOO_MANY_SEATS');
  }

  return transaction(async (db) => {
    await holds.lockUser(userId, db);
    const previous = await holds.findUnfinished(userId, db);
    if (previous?.estado === 'en_pago') throw paymentInProgress();
    const { clasificacion } = await lockShowtimeOnSale(showtimeId, db);
    if (SOLO_ADULTOS.includes(clasificacion) && seats.some((seat) => seat.tipoEntrada === 'nino')) {
      throw badRequest(`Esta película es ${clasificacion}: no se venden entradas de niño`, 'CHILD_NOT_ALLOWED');
    }

    const seatIds = seats.map((seat) => seat.asientoId);
    const found = await holds.findSeats(showtimeId, seatIds, db);
    if (found.length < seatIds.length || found.some((seat) => seat.estaDeshabilitado)) {
      throw badRequest('Alguno de los asientos no existe en esta función', 'INVALID_SEATS');
    }
    const held = new Set((await holds.findHeldByOthers(seatIds, userId, db)).map((row) => row.asientoId));
    const taken = found.filter((seat) => seat.estaOcupado || held.has(seat.id)).map((seat) => seat.asiento);
    if (taken.length > 0) {
      const message = taken.length > 1 ? `Los asientos ${taken.join(', ')} ya no están libres` : `El asiento ${taken[0]} ya no está libre`;
      throw conflict(message, 'SEATS_TAKEN');
    }

    await holds.clearSeats(seatIds, db);
    const keep = previous?.vigente && previous.funcionId === showtimeId;
    if (previous && !keep) await holds.finish(previous.id, 'liberada', db);
    const { id } = keep ? previous : await holds.create(userId, showtimeId, settings.reservaMinutos, db);
    await holds.replaceSeats(id, seats, db);
    return present(await holds.findDetail(id, db), settings);
  });
};

/** La reserva vigente de una persona, o null */
const current = async (userId) => {
  const unfinished = await holds.findUnfinished(userId);
  return unfinished?.vigente ? present(await holds.findDetail(unfinished.id), await getSettings()) : null;
};

/** Suelta los asientos. Repetirlo no falla */
const release = (userId, holdId) =>
  transaction(async (db) => {
    await holds.lockUser(userId, db);
    const found = await holds.findById(holdId, db);
    if (!found || found.usuarioId !== userId) throw notFound('Reserva no encontrada', 'HOLD_NOT_FOUND');
    if (found.estado === 'en_pago') throw paymentInProgress();
    if (found.estado === 'activa') await holds.finish(holdId, 'liberada', db);
    return { id: holdId, estado: found.estado === 'pagada' ? 'pagada' : 'liberada' };
  });

module.exports = { hold, current, release, lockShowtimeOnSale };
