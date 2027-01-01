/** Promociones que el administrador enciende o apaga. Lo que descuenta cada una está en promotions.rules */
const repository = require('./promotions.repository');
const bar = require('../bar/bar.repository');
const { PROMOTIONS, KEYS, offersFor, worksNow } = require('./promotions.rules');
const { getSettings } = require('../../shared/settings/settings.service');
const { badRequest, notFound } = require('../../shared/errors');

/** Las que descuentan ahora: su clave y, si es de un producto, cuál */
const findActive = async (db) => {
  const rows = await repository.findAll(db);
  return new Map(rows.filter((row) => row.activa).map((row) => [row.clave, row.productoId]));
};

/** Lo que se anuncia al elegir los asientos de una función */
const forShowtime = async (showtime) => {
  const [active, settings] = await Promise.all([findActive(), getSettings()]);
  return offersFor(showtime, active, settings).map((clave) => {
    const { nombre, resumen } = PROMOTIONS[clave].describe(settings);
    return { clave, nombre, resumen };
  });
};

const present = (row, settings) => {
  const { tipo, describe, exists } = PROMOTIONS[row.clave];
  const needsProduct = row.clave === 'noche_dos';
  const { hasta, ...texts } = describe(settings);
  return {
    clave: row.clave,
    tipo,
    ...texts,
    hoy: worksNow({ ...texts, hasta }, new Date()),
    productoId: row.productoId,
    imagen: row.productoImagen,
    vigente: row.activa && (exists?.(settings) ?? true) && (!needsProduct || row.productoDisponible),
    activa: row.activa,
    pideProducto: needsProduct
  };
};

const list = async () => {
  const [rows, settings] = await Promise.all([repository.findAll(), getSettings()]);
  return rows
    .filter((row) => PROMOTIONS[row.clave])
    .sort((a, b) => KEYS.indexOf(a.clave) - KEYS.indexOf(b.clave))
    .map((row) => present(row, settings));
};

/** Lo que ve cualquiera: solo las que se pueden usar */
const listCurrent = async () =>
  (await list()).filter((promotion) => promotion.vigente).map(({ vigente, activa, pideProducto, ...visible }) => visible);

const update = async (key, changes) => {
  if (!PROMOTIONS[key]) throw notFound('Promoción no encontrada');
  if (changes.productoId != null) {
    if (key !== 'noche_dos') throw badRequest('Esta promoción no es de un producto');
    const product = await bar.findById(changes.productoId);
    if (!product?.esCombo) throw badRequest('Elige un combo del bar');
  }
  if (!(await repository.update(key, changes))) throw notFound('Promoción no encontrada');
  return (await list()).find((promotion) => promotion.clave === key);
};

module.exports = { findActive, forShowtime, list, listCurrent, update };
