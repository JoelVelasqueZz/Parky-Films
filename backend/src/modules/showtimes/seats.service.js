/** Plano de asientos de una función: se crea según la sala y la cantidad que se ofrece */
const showtimes = require('./showtimes.repository');
const { getSettings } = require('../../shared/settings/settings.service');

// Tamaño habitual de cada sala
const SALAS = {
  'Sala VIP': { baseFilas: 6, baseAsientosPorFila: 8 },
  'Sala IMAX': { baseFilas: 8, baseAsientosPorFila: 12 },
  'Sala Premium': { baseFilas: 7, baseAsientosPorFila: 10 },
  'Sala 1': { baseFilas: 6, baseAsientosPorFila: 10 },
  'Sala 2': { baseFilas: 8, baseAsientosPorFila: 12 },
  'Sala 3': { baseFilas: 6, baseAsientosPorFila: 8 }
};

const letra = (i) => String.fromCharCode(65 + i); // A, B, C…

/** Filas y asientos por fila que mejor se ajustan al total, sin alejarse de la forma de la sala */
function getSalaConfiguration(nombreSala, totalAsientos) {
  const configBase = SALAS[nombreSala] || { baseFilas: 6, baseAsientosPorFila: 10 };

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

/** Crea los asientos de una función que todavía no los tiene */
const generateSeats = async (funcionId) => {
  const funcion = await showtimes.findActive(funcionId);
  if (!funcion) throw new Error('Función no encontrada');
  if ((await showtimes.countSeats(funcionId)) > 0) throw new Error('Esta función ya tiene asientos generados');

  const configuracion = getSalaConfiguration(funcion.sala, funcion.asientosDisponibles);
  const { precioVipMultiplicador: multiplicadorVip } = await getSettings();
  let total = 0;
  let disponibles = 0;
  let vip = 0;

  for (let fila = 0; fila < configuracion.filas; fila++) {
    const esVip = configuracion.filasVip.includes(letra(fila));
    const precio = esVip ? Math.round(funcion.precio * multiplicadorVip * 100) / 100 : funcion.precio;

    for (let numero = 1; numero <= configuracion.asientosPorFila; numero++) {
      // Los que sobran de la cantidad ofrecida quedan deshabilitados
      const deshabilitado = disponibles >= funcion.asientosDisponibles;
      await showtimes.addSeat({ funcionId, fila: letra(fila), numero, esVip, precio, deshabilitado });
      total++;
      if (!deshabilitado) {
        disponibles++;
        if (esVip) vip++;
      }
    }
  }

  const { filas, asientosPorFila, filasVip } = configuracion;
  return { total, disponibles, vip, configuracion: { filas, asientosPorFila, filasVip } };
};

module.exports = { generateSeats, getSalaConfiguration };
