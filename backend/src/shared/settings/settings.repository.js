const { query } = require('../db');

/** Ajustes numéricos guardados, como filas { clave, valor } */
const findNumbers = async (keys) => (await query(
  "SELECT clave, valor FROM configuracion_sistema WHERE tipo = 'number' AND clave = ANY($1)",
  [keys]
)).rows;

module.exports = { findNumbers };
