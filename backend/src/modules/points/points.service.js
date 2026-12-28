const repository = require('./points.repository');
const { getSettings } = require('../../shared/settings/settings.service');
const { badRequest } = require('../../shared/errors');

/** 100 puntos = $1 */
const pointsValue = (points) => (points > 0 ? Math.round(points) / 100 : 0);

const getBalance = async (userId) =>
  (await repository.findBalance(userId)) ??
  (await repository.createBalance(userId)) ?? {
    puntosActuales: 0,
    totalGanados: 0,
    totalUsados: 0,
    fechaActualizacion: new Date()
  };

/** Suma o resta puntos y deja constancia del movimiento */
const move = async (userId, type, points, concept, metadata) => {
  const before = (await getBalance(userId)).puntosActuales || 0;
  if (type === 'uso' && before < points) {
    throw badRequest(`Puntos insuficientes. Tienes ${before}, necesitas ${points}`, 'INSUFFICIENT_POINTS');
  }

  const change = type === 'uso' ? repository.subtractFromBalance : repository.addToBalance;
  const updated = await change(userId, points);
  if (!updated) throw new Error('No se pudo actualizar los puntos del usuario');

  const after = updated.puntosActuales;
  await repository.insertTransaction({ userId, type, points, concept, before, after, metadata });
  return { puntos: points, puntosAnteriores: before, puntosNuevos: after };
};

const addPoints = (userId, points, concept, metadata = null) => move(userId, 'ganancia', points, concept, metadata);

const usePoints = (userId, points, concept, metadata = null) => move(userId, 'uso', points, concept, metadata);

const canUsePoints = async (userId, points) => ((await getBalance(userId)).puntosActuales || 0) >= points;

/** Los puntos de bienvenida se otorgan una sola vez */
const giveWelcomePoints = async (userId) => {
  const nothing = async () => ({ puntosGanados: 0, puntosTotales: (await getBalance(userId)).puntosActuales || 0 });
  if (await repository.hasWelcomePoints(userId)) return nothing();

  const { puntosBienvenida } = await getSettings();
  if (puntosBienvenida <= 0) return nothing();

  const result = await addPoints(userId, puntosBienvenida, 'Puntos de bienvenida', { tipo: 'bienvenida' });
  return { puntosGanados: puntosBienvenida, puntosTotales: result.puntosNuevos };
};

/** Puntos que da una compra, según el ajuste de puntos por dólar */
const rewardPurchase = async (userId, total, { orderId, paymentMethod, items } = {}) => {
  const { puntosPorDolar } = await getSettings();
  const earned = Math.floor(total * puntosPorDolar);
  if (earned <= 0) return { ganados: 0, total: 0 };

  const result = await addPoints(userId, earned, `Compra - Orden ${orderId || 'N/A'} ($${total.toFixed(2)})`, {
    orden_id: orderId,
    total_compra: total,
    metodo_pago: paymentMethod,
    fecha_compra: new Date().toISOString(),
    puntos_por_dolar: puntosPorDolar,
    items
  });
  return { ganados: earned, total: result.puntosNuevos };
};

const getHistory = (userId, limit, offset) => repository.findTransactions(userId, limit, offset);

module.exports = {
  pointsValue,
  getBalance,
  addPoints,
  usePoints,
  canUsePoints,
  giveWelcomePoints,
  rewardPurchase,
  getHistory
};
