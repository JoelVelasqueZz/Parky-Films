/** Plano de asientos de una función: se crea según la sala y la cantidad que se ofrece */
const showtimes = require('./showtimes.repository');
const { getSettings } = require('../../shared/settings/settings.service');
const { transaction } = require('../../shared/db');

// Tamaño habitual de cada sala
const SALAS = {
  'Sala VIP': { baseFilas: 6, baseAsientosPorFila: 8 },
  'Sala IMAX': { baseFilas: 8, baseAsientosPorFila: 12 },
  'Sala Premium': { baseFilas: 7, baseAsientosPorFila: 10 },
  'Sala 1': { baseFilas: 6, baseAsientosPorFila: 10 },
  'Sala 2': { baseFilas: 8, baseAsientosPorFila: 12 },
  'Sala 3': { baseFilas: 6, baseAsientosPorFila: 8 },
  'Sala 6': { baseFilas: 8, baseAsientosPorFila: 12 }
};

const letra = (i) => String.fromCharCode(65 + i); // A, B, C…
const DEFAULT_ROOM = { baseFilas: 6, baseAsientosPorFila: 10 };

/** Las butacas vendidas solo se conservan entre salas de la misma forma */
const sameLayout = (a, b) => JSON.stringify(SALAS[a] ?? DEFAULT_ROOM) === JSON.stringify(SALAS[b] ?? DEFAULT_ROOM);

/** Filas y asientos por fila que mejor se ajustan al total, sin alejarse de la forma de la sala */
function getSalaConfiguration(nombreSala, totalAsientos) {
  const configBase = SALAS[nombreSala] || DEFAULT_ROOM;

  let mejor = null;
  let menorPuntuacion = Infinity;
  for (let filas = Math.max(4, configBase.baseFilas - 2); filas <= configBase.baseFilas + 3; filas++) {
    for (
      let porFila = Math.max(4, configBase.baseAsientosPorFila - 3);
      porFila <= configBase.baseAsientosPorFila + 4;
      porFila++
    ) {
      if (filas * porFila < totalAsientos) continue;
      // Pesan los asientos que sobran y la distancia a la forma habitual
      const distancia = Math.abs(filas - configBase.baseFilas) + Math.abs(porFila - configBase.baseAsientosPorFila);
      const puntuacion = filas * porFila - totalAsientos + distancia * 2;
      if (puntuacion < menorPuntuacion) {
        menorPuntuacion = puntuacion;
        mejor = { filas, asientosPorFila: porFila };
      }
    }
  }
  if (!mejor) {
    const filas = Math.max(4, Math.ceil(Math.sqrt(totalAsientos)));
    mejor = { filas, asientosPorFila: Math.ceil(totalAsientos / filas) };
  }

  // Las últimas filas son VIP: un tercio de la sala, hasta tres
  const filasVip = Array.from({ length: mejor.filas }, (_, i) => letra(i)).slice(
    -Math.min(3, Math.ceil(mejor.filas / 3))
  );
  return { ...mejor, filasVip };
}

/** Crea el plano de una función bloqueada en `db` */
const createSeats = async (funcion, db) => {
  const configuracion = getSalaConfiguration(funcion.sala, funcion.asientosDisponibles);
  const { precioVipMultiplicador: multiplicadorVip } = await getSettings();
  const asientos = [];
  let disponibles = 0;
  let vip = 0;

  for (let fila = 0; fila < configuracion.filas; fila++) {
    const esVip = configuracion.filasVip.includes(letra(fila));
    const precio = esVip ? Math.round(funcion.precio * multiplicadorVip * 100) / 100 : funcion.precio;

    for (let numero = 1; numero <= configuracion.asientosPorFila; numero++) {
      // Los que sobran de la cantidad ofrecida quedan deshabilitados
      const deshabilitado = disponibles >= funcion.asientosDisponibles;
      asientos.push({ fila: letra(fila), numero, vip: esVip, precio, deshabilitado });
      if (!deshabilitado) {
        disponibles++;
        if (esVip) vip++;
      }
    }
  }

  await showtimes.addSeats(funcion.id, asientos, db);
  const { filas, asientosPorFila, filasVip } = configuracion;
  return { total: asientos.length, disponibles, vip, configuracion: { filas, asientosPorFila, filasVip } };
};

/** Crea el plano si falta. Dos personas que lo abren a la vez no lo crean dos veces */
const generateSeats = (funcionId) =>
  transaction(async (db) => {
    const funcion = await showtimes.lock(funcionId, db);
    if (!funcion) throw new Error('Función no encontrada');
    return (await showtimes.countSeats(funcionId, db)) > 0 ? null : createSeats(funcion, db);
  });

module.exports = { createSeats, generateSeats, getSalaConfiguration, sameLayout };
