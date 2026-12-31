const points = require('./points.service');
const { asyncHandler } = require('../../shared/middleware/error-handler');

const getBalance = asyncHandler(async (req, res) => {
  const balance = await points.getBalance(req.user.id);
  res.json({ data: { ...balance, valorDolares: points.pointsValue(balance.puntosActuales) } });
});

const getHistory = asyncHandler(async (req, res) => {
  const page = parseInt(req.query.page) || 1;
  const limit = parseInt(req.query.limit) || 20;
  const data = await points.getHistory(req.user.id, limit, (page - 1) * limit);
  res.json({ data, pagination: { page, limit, total: data.length, hasMore: data.length === limit } });
});

const giveWelcomePoints = asyncHandler(async (req, res) => {
  res.json({ data: await points.giveWelcomePoints(req.user.id) });
});

const getValue = (req, res) => {
  const puntos = parseInt(req.params.puntos);
  const valorDolares = points.pointsValue(puntos);
  res.json({ data: { puntos, valorDolares, equivalencia: `${puntos} puntos = $${valorDolares.toFixed(2)}` } });
};

module.exports = { getBalance, getHistory, giveWelcomePoints, getValue };
