const { asyncHandler } = require('../middleware/error-handler');
const { getSettings } = require('./settings.service');

/** Tarifas públicas: la web las usa para mostrar precios */
const getRates = asyncHandler(async (req, res) => {
  res.json({ data: await getSettings() });
});

module.exports = { getRates };
