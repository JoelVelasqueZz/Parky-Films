const config = require('./config.repository');
const { clearSettingsCache } = require('../../shared/settings/settings.service');
const { badRequest, notFound } = require('../../shared/errors');
const { esDecimal, esEntero } = require('../../shared/middleware/validators');

// Mínimo y máximo de los ajustes que se cobran o que limitan la compra. Los demás, entre 0 y 1000000
const PORCENTAJE = { min: 0, max: 100 };
const PRECIO = { min: 0.01, max: 9999.99 };
const LIMITS = {
  limpieza_minutos: { min: 0, max: 240, entero: true },
  dia_barato: { min: 0, max: 7, entero: true },
  dia_barato_descuento: PORCENTAJE,
  precio_2d: PRECIO,
  precio_3d: PRECIO,
  precio_imax: PRECIO,
  precio_4dx: PRECIO,
  precio_screenx: PRECIO,
  impuesto_porcentaje: PORCENTAJE,
  cargo_servicio_porcentaje: PORCENTAJE,
  entrada_nino_porcentaje: PORCENTAJE,
  entrada_tercera_edad_porcentaje: PORCENTAJE,
  entrada_discapacidad_porcentaje: PORCENTAJE,
  precio_vip_multiplicador: { min: 1, max: 5 },
  reserva_minutos: { min: 1, max: 60, entero: true },
  compra_max_entradas: { min: 1, max: 20, entero: true },
  cancelacion_minutos: { min: 0, max: 10080, entero: true }
};

const isJson = (value) => {
  try {
    JSON.parse(value);
    return true;
  } catch {
    return false;
  }
};

const reasonToReject = (key, type, value) => {
  if (type === 'number') {
    const { min, max, entero } = LIMITS[key] ?? { min: 0, max: 1000000 };
    if (!(entero ? esEntero : esDecimal)(value, min, max)) {
      return `El valor debe ser un número${entero ? ' entero' : ''} entre ${min} y ${max}`;
    }
  }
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

  const message = reasonToReject(key, type, value);
  if (message) throw badRequest(message, 'INVALID_DATA', [{ field: 'valor', message }]);

  const saved = await config.update(key, type === 'boolean' ? value.toLowerCase() : value);
  clearSettingsCache();

  const asientosActualizados = key === 'precio_vip_multiplicador' ? await config.repriceFreeVipSeats(value) : null;
  return { ...saved, asientosActualizados };
};

module.exports = { findAll: config.findAll, update };
