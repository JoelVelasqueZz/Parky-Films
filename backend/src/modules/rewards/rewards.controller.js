const service = require('./rewards.service');
const { asyncHandler } = require('../../shared/middleware/error-handler');

const getRewards = asyncHandler(async (req, res) => {
  res.json({ data: await service.getRewards(req.query.categoria, req.query.limite) });
});

const getCategories = asyncHandler(async (req, res) => {
  res.json({ data: await service.getCategories() });
});

const redeem = asyncHandler(async (req, res) => {
  res.json({ data: await service.redeem(req.user.id, parseInt(req.params.id)) });
});

const getMyRedemptions = asyncHandler(async (req, res) => {
  const includeUsed = String(req.query.incluirUsados ?? 'true').toLowerCase() === 'true';
  res.json({ data: await service.getRedemptions(req.user.id, includeUsed) });
});

const useCode = asyncHandler(async (req, res) => {
  res.json({ data: await service.useCode(req.params.codigo.trim().toUpperCase(), req.user) });
});

const create = asyncHandler(async (req, res) => {
  res.status(201).json({ data: await service.create(req.body) });
});

const update = asyncHandler(async (req, res) => {
  res.json({ data: await service.update(parseInt(req.params.id), req.body) });
});

const remove = asyncHandler(async (req, res) => {
  res.json({ data: await service.remove(parseInt(req.params.id)) });
});

const getStats = asyncHandler(async (req, res) => {
  res.json({ data: await service.getStats() });
});

module.exports = {
  getRewards,
  getCategories,
  redeem,
  getMyRedemptions,
  useCode,
  create,
  update,
  remove,
  getStats
};
