/** Lo que una persona guarda sobre sí misma. Todo se pide con su propio id */
const { one, many } = require('../../shared/db');

const PROFILE = `apellido, telefono, documento_tipo, documento, fecha_nacimiento,
  acepta_promociones, acepta_recomendaciones, generos_favoritos, formato_favorito`;

const findProfile = (userId, db) => one(`SELECT ${PROFILE} FROM usuarios WHERE id = $1`, [userId], db);

const COLUMNS = {
  apellido: 'apellido',
  telefono: 'telefono',
  documentoTipo: 'documento_tipo',
  documento: 'documento',
  fechaNacimiento: 'fecha_nacimiento',
  promociones: 'acepta_promociones',
  recomendaciones: 'acepta_recomendaciones',
  generos: 'generos_favoritos',
  formato: 'formato_favorito'
};

/** Cambia solo lo que llega; `null` lo vacía */
const update = (userId, changes) => {
  const names = Object.keys(changes).filter((name) => Object.hasOwn(COLUMNS, name) && changes[name] !== undefined);
  if (names.length === 0) return Promise.resolve();
  const sets = names.map((name, i) => `${COLUMNS[name]} = $${i + 2}`).join(', ');
  return one(`UPDATE usuarios SET ${sets}, fecha_actualizacion = CURRENT_TIMESTAMP WHERE id = $1 RETURNING id`, [
    userId,
    ...names.map((name) => changes[name])
  ]);
};

/** ¿Está en este lado de los 15 años? Lo decide la fecha de Ecuador */
const isUnder15 = async (birthday) =>
  (await one("SELECT $1::date > (CURRENT_DATE - INTERVAL '15 years')::date AS menor", [birthday])).menor;

// ==================== TARJETAS DE PRUEBA ====================

const CARD = 'id, marca, ultimos4, mes, anio';

const findCards = (userId) => many(`SELECT ${CARD} FROM tarjetas_guardadas WHERE usuario_id = $1 ORDER BY id`, [userId]);

/** Sirve hasta el último día del mes que dice */
const findCard = (userId, id) =>
  one(
    `SELECT ${CARD}, make_date(anio, mes, 1) + INTERVAL '1 month' <= CURRENT_DATE AS vencida
       FROM tarjetas_guardadas WHERE id = $2 AND usuario_id = $1`,
    [userId, id]
  );

const insertCard = (userId, { marca, ultimos4, mes, anio }) =>
  one(
    `INSERT INTO tarjetas_guardadas (usuario_id, marca, ultimos4, mes, anio) VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (usuario_id, marca, ultimos4) DO UPDATE SET mes = $4, anio = $5
     RETURNING ${CARD}`,
    [userId, marca, ultimos4, mes, anio]
  );

const removeCard = (userId, id) => one('DELETE FROM tarjetas_guardadas WHERE id = $2 AND usuario_id = $1 RETURNING id', [userId, id]);

// ==================== FACTURACIÓN ====================

const findBilling = (userId) =>
  one('SELECT documento_tipo, documento, nombre, direccion FROM datos_facturacion WHERE usuario_id = $1', [userId]);

const saveBilling = (userId, { documentoTipo, documento, nombre, direccion }) =>
  one(
    `INSERT INTO datos_facturacion (usuario_id, documento_tipo, documento, nombre, direccion) VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (usuario_id) DO UPDATE SET documento_tipo = $2, documento = $3, nombre = $4, direccion = $5
     RETURNING usuario_id`,
    [userId, documentoTipo, documento, nombre, direccion]
  );

const removeBilling = (userId) => one('DELETE FROM datos_facturacion WHERE usuario_id = $1 RETURNING usuario_id', [userId]);

// ==================== TÉRMINOS ====================

const hasAccepted = async (userId, version, db) =>
  Boolean(await one('SELECT 1 AS si FROM aceptaciones WHERE usuario_id = $1 AND version = $2', [userId, version], db));

/** La primera aceptación de cada versión es la que vale: repetirla no cambia su fecha */
const accept = (userId, version, db) =>
  one(
    `INSERT INTO aceptaciones (usuario_id, version, mayor_de_15) VALUES ($1, $2, true)
     ON CONFLICT (usuario_id, version) DO UPDATE SET mayor_de_15 = true RETURNING id`,
    [userId, version],
    db
  );

module.exports = {
  findProfile,
  update,
  isUnder15,
  findCards,
  findCard,
  insertCard,
  removeCard,
  findBilling,
  saveBilling,
  removeBilling,
  hasAccepted,
  accept
};
