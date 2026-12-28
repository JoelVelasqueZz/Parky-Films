const config = require('./config.repository');
const { clearSettingsCache } = require('../../shared/settings/settings.service');
const { badRequest, notFound } = require('../../shared/errors');
const { esDecimal } = require('../../shared/middleware/validators');

const isJson = (value) => {
  try {
    JSON.parse(value);
    return true;
  } catch {
    return false;
  }
};

const reasonToReject = (type, value) => {
  if (type === 'number' && !esDecimal(value, 0, 1000000)) return 'El valor debe ser un número entre 0 y 1000000';
  if (type === 'boolean' && !['true', 'false'].includes(value.toLowerCase())) return 'El valor debe ser true o false';
  if (type === 'json' && !isJson(value)) return 'El valor no es un JSON válido';
  if (type === 'string' && value === '') return 'El valor no puede estar vacío';
  return null;
};

/** Cambia un ajuste. `asientosActualizados` solo tiene valor al cambiar el multiplicador VIP */
const update = async (key, rawValue) => {
  const value = rawValue !== undefined ? String(rawValue).trim() : '';
  const type = await config.findType(key);
  if (type === undefined) throw notFound('Esa configuración no existe', 'SETTING_NOT_FOUND');

  const message = reasonToReject(type, value);
  if (message) throw badRequest(message, 'INVALID_DATA', [{ field: 'valor', message }]);

  const saved = await config.update(key, type === 'boolean' ? value.toLowerCase() : value);
  clearSettingsCache();

  const asientosActualizados = key === 'precio_vip_multiplicador' ? await config.repriceFreeVipSeats(value) : null;
  return { ...saved, asientosActualizados };
};

module.exports = { findAll: config.findAll, update };
