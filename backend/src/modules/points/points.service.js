const repository = require('./points.repository');
const { getSettings } = require('../../shared/settings/settings.service');
const { transaction } = require('../../shared/db');
const { badRequest } = require('../../shared/errors');

/** 100 puntos = $1 */
const pointsValue = (points) => (points > 0 ? Math.round(points) / 100 : 0);

const getBalance = async (userId, db) =>
  (await repository.findBalance(userId, db)) ??
  (await repository.createBalance(userId, db)) ?? {
    puntosActuales: 0,
    totalGanados: 0,
    totalUsados: 0,
    fechaActualizacion: new Date()
  };

// Cómo cambia cada movimiento el saldo y los totales
const EFFECTS = {
  ganancia: (points) => ({ current: points, earned: points }),
  uso: (points) => ({ current: -points, used: points }),
  devolucion: (points) => ({ current: points, used: -points }),
  reverso: (points) => ({ current: -points, earned: -points })
};

/** Usa la transacción de quien llama o abre una */
const within = (db, action) => (db ? action(db) : transaction(action));

/** Cambia el saldo y deja constancia. Nunca lo deja negativo */
const move = (userId, type, points, concept, metadata, db) =>
  within(db, async (client) => {
    const before = (await repository.lockBalance(userId, client)).puntosActuales;
    const effect = EFFECTS[type](points);
    if (before + effect.current < 0) {
      throw badRequest(`Puntos insuficientes. Tienes ${before}, necesitas ${points}`, 'INSUFFICIENT_POINTS');
    }

    const after = (await repository.changeBalance(userId, effect, client)).puntosActuales;
    await repository.insertTransaction({ userId, type, points, concept, before, after, metadata }, client);
    return { puntos: points, puntosAnteriores: before, puntosNuevos: after };
  });

const addPoints = (userId, points, concept, metadata = null, db) => move(userId, 'ganancia', points, concept, metadata, db);

const usePoints = (userId, points, concept, metadata = null, db) => move(userId, 'uso', points, concept, metadata, db);

/** Devuelve puntos que se habían usado */
const returnPoints = (userId, points, concept, metadata = null, db) => move(userId, 'devolucion', points, concept, metadata, db);

/** Quita puntos que se habían ganado */
const revokePoints = (userId, points, concept, metadata = null, db) => move(userId, 'reverso', points, concept, metadata, db);

const canUsePoints = async (userId, points) => ((await getBalance(userId)).puntosActuales || 0) >= points;

/** Los puntos de bienvenida se otorgan una sola vez, aunque lleguen dos peticiones juntas */
const giveWelcomePoints = async (userId) => {
  const { puntosBienvenida } = await getSettings();
  return transaction(async (db) => {
    const { puntosActuales } = await repository.lockBalance(userId, db);
    if (puntosBienvenida <= 0 || (await repository.hasWelcomePoints(userId, db))) {
      return { puntosGanados: 0, puntosTotales: puntosActuales };
    }
    const result = await addPoints(userId, puntosBienvenida, 'Puntos de bienvenida', { tipo: 'bienvenida' }, db);
    return { puntosGanados: puntosBienvenida, puntosTotales: result.puntosNuevos };
  });
};

/** Puntos que da una compra, según el ajuste de puntos por dólar */
const pointsFor = (total, { puntosPorDolar }) => Math.floor((Math.round(total * 100) * puntosPorDolar) / 100);

const rewardPurchase = async (userId, total, { orderId, paymentMethod, items } = {}, db) => {
  const settings = await getSettings();
  const earned = pointsFor(total, settings);
  if (earned <= 0) return { ganados: 0, total: 0 };

  const result = await addPoints(userId, earned, `Compra - Orden ${orderId || 'N/A'} ($${total.toFixed(2)})`, {
    orden_id: orderId,
    total_compra: total,
    metodo_pago: paymentMethod,
    fecha_compra: new Date().toISOString(),
    puntos_por_dolar: settings.puntosPorDolar,
    items
  }, db);
  return { ganados: earned, total: result.puntosNuevos };
};

const getHistory = (userId, limit, offset) => repository.findTransactions(userId, limit, offset);

module.exports = {
  pointsValue,
  getBalance,
  addPoints,
  usePoints,
  returnPoints,
  revokePoints,
  pointsFor,
  canUsePoints,
  giveWelcomePoints,
  rewardPurchase,
  getHistory
};
