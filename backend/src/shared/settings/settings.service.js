/**
 * Ajustes de tarifas y puntos que el administrador cambia desde el panel.
 * Se leen de la base con una caché corta para no consultarla en cada cálculo.
 */
const repository = require('./settings.repository');
const { camelCase } = require('../db');

// Las claves son las de la tabla configuracion_sistema; quien los lee los recibe en camelCase
const DEFAULTS = {
  puntos_por_dolar: 1,
  puntos_bienvenida: 50,
  precio_entrada_base: 8.5,
  precio_vip_multiplicador: 1.5,
  impuesto_porcentaje: 8,
  cargo_servicio_porcentaje: 5,
  reserva_minutos: 10,
  compra_max_entradas: 10,
  cancelacion_minutos: 60,
  entrada_nino_porcentaje: 75,
  entrada_tercera_edad_porcentaje: 50,
  entrada_discapacidad_porcentaje: 50
};

const CACHE_MS = 15000;
let cache = null;
let cacheUntil = 0;

const getSettings = async () => {
  if (cache && Date.now() < cacheUntil) return cache;

  const values = { ...DEFAULTS };
  try {
    for (const { clave, valor } of await repository.findNumbers(Object.keys(DEFAULTS))) {
      const number = parseFloat(valor);
      if (Number.isFinite(number) && number >= 0) values[clave] = number;
    }
  } catch (error) {
    console.error('No se pudieron leer los ajustes, se usan los valores por defecto:', error.message);
    return camelCase(values);
  }

  cache = camelCase(values);
  cacheUntil = Date.now() + CACHE_MS;
  return cache;
};

/** Olvida la caché para que los cambios del administrador apliquen al momento */
const clearSettingsCache = () => {
  cache = null;
  cacheUntil = 0;
};

/**
 * Total de una compra en centavos: el cargo por servicio va sobre el subtotal y el impuesto sobre ambos.
 * En centavos la suma siempre coincide con lo que se muestra
 */
const totalsInCents = (subtotal, settings) => {
  const serviceFee = Math.round((subtotal * settings.cargoServicioPorcentaje) / 100);
  const taxes = Math.round(((subtotal + serviceFee) * settings.impuestoPorcentaje) / 100);
  return { subtotal, serviceFee, taxes, total: subtotal + serviceFee + taxes };
};

const calculateTotals = async (subtotal) => {
  const cents = totalsInCents(Math.round(subtotal * 100), await getSettings());
  return Object.fromEntries(Object.entries(cents).map(([name, amount]) => [name, amount / 100]));
};

module.exports = { getSettings, clearSettingsCache, calculateTotals, totalsInCents };
