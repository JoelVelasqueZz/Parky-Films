/** Tarjetas de prueba: el pago es una demostración y nadie escribe un número */
const TEST_CARDS = {
  aprobada: { nombre: 'Tarjeta aprobada', descripcion: 'El pago se completa' },
  rechazada: { nombre: 'Tarjeta rechazada', descripcion: 'El banco no acepta el pago' },
  sin_respuesta: { nombre: 'Tarjeta sin respuesta', descripcion: 'El banco no contesta y no se cobra nada' }
};

const list = () => Object.entries(TEST_CARDS).map(([id, card]) => ({ id, ...card }));

const RESULTS = {
  aprobada: { approved: true },
  rechazada: { state: 'rechazado', reason: 'El banco rechazó la tarjeta. No se hizo ningún cobro.' },
  sin_respuesta: { state: 'sin_respuesta', reason: 'El banco no respondió. No se hizo ningún cobro: puedes intentarlo otra vez.' }
};

/** Lo que respondería el banco */
const charge = async (card) => RESULTS[card];

module.exports = { TEST_CARDS: Object.keys(TEST_CARDS), list, charge };
