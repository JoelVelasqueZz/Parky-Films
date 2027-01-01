/** La entrada en la puerta. Cada compra entra una sola vez por función, aunque dos la lean a la vez */
const tickets = require('./tickets.repository');
const orders = require('../orders/orders.repository');
const showtimes = require('../showtimes/showtimes.repository');
const { readCode } = require('../../shared/ticket-code');
const { transaction } = require('../../shared/db');

const FAKE = { resultado: 'falsa' };

/** La función de la que se habla: la que está abierta, si no la siguiente, si no la última */
const relevant = (shows) =>
  shows.find((show) => !show.terminada && !show.temprano) ?? shows.find((show) => !show.terminada) ?? shows.at(-1);

/** Lo que ve el personal: cuántos son, de qué tipo y para qué función. Nada de quién compró */
const summary = (show) => {
  const tipos = { adulto: 0, nino: 0, ...Object.fromEntries(show.tipos) };
  return {
    personas: Object.values(tipos).reduce((total, cantidad) => total + Number(cantidad), 0),
    tipos,
    asientos: show.asientos,
    funcion: {
      titulo: show.titulo,
      clasificacion: show.clasificacion,
      fecha: show.fecha,
      hora: show.hora,
      sala: show.sala,
      formato: show.formato,
      idioma: show.idioma
    }
  };
};

const validate = async (text, staff) => {
  const code = readCode(text);
  const order = code && (await tickets.findByCode(code));
  if (!order) return FAKE;
  if (order.soloBar) return { ...FAKE, soloBar: true };

  return transaction(async (db) => {
    // El mismo orden de bloqueo que cancelar y cambiar una función: primero la función, después la compra
    for (const showtimeId of [...order.funciones].sort()) await showtimes.lock(showtimeId, db);
    await orders.lock(order.id, db);

    const show = relevant(await tickets.findShows(order.id, db));
    // Solo una función borrada a mano deja un código sin función
    if (!show) return { resultado: 'cancelada' };

    const detail = summary(show);
    if (show.ordenEstado !== 'completada' || show.estado === 'cancelada') return { resultado: 'cancelada', ...detail };
    if (show.usadaEn) return { resultado: 'ya_usada', usadaEn: show.usadaEn, ...detail };
    if (show.temprano) return { resultado: 'temprano', ...detail };
    if (show.terminada) return { resultado: 'terminada', ...detail };

    await tickets.markUsed(order.id, show.funcionId, staff.id, db);
    return { resultado: 'valida', ...detail };
  });
};

module.exports = { validate, findToday: tickets.findToday };
