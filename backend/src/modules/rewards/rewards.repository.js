const { one, many } = require('../../shared/db');

const COLUMNS = `id, nombre, descripcion, categoria, puntos_requeridos, imagen AS imagen_url, disponible, stock,
  tipo, valor, limite_por_usuario, validez_dias, terminos, fecha_creacion`;

// Campo de la API → columna
const FIELDS = {
  nombre: 'nombre',
  descripcion: 'descripcion',
  categoria: 'categoria',
  puntosRequeridos: 'puntos_requeridos',
  imagenUrl: 'imagen',
  disponible: 'disponible',
  stock: 'stock',
  tipo: 'tipo',
  valor: 'valor',
  limitePorUsuario: 'limite_por_usuario',
  validezDias: 'validez_dias',
  terminos: 'terminos'
};

const findAvailable = (categoria) =>
  categoria
    ? many(`SELECT ${COLUMNS} FROM recompensas WHERE categoria = $1 AND disponible = true ORDER BY puntos_requeridos`, [
        categoria
      ])
    : many(`SELECT ${COLUMNS} FROM recompensas WHERE disponible = true ORDER BY categoria, puntos_requeridos`);

const findById = (id, db) =>
  one(`SELECT ${COLUMNS} FROM recompensas WHERE id = $1 ${db ? 'FOR UPDATE' : ''}`, [id], db);

const findCategories = async () =>
  (await many('SELECT DISTINCT categoria FROM recompensas WHERE disponible = true ORDER BY categoria')).map(
    (row) => row.categoria
  );

/** `reward` usa los nombres de la API; los campos que no trae quedan con su valor por defecto */
const insert = (reward) => {
  const fields = Object.keys(FIELDS).filter((field) => reward[field] !== undefined);
  return one(
    `INSERT INTO recompensas (${fields.map((field) => FIELDS[field]).join(', ')})
     VALUES (${fields.map((_, i) => `$${i + 1}`).join(', ')})
     RETURNING ${COLUMNS}`,
    fields.map((field) => reward[field])
  );
};

/** Cambia solo los campos que trae `changes` */
const update = (id, changes) => {
  const fields = Object.keys(FIELDS).filter((field) => changes[field] !== undefined);
  if (fields.length === 0) return findById(id);
  return one(
    `UPDATE recompensas SET ${fields.map((field, i) => `${FIELDS[field]} = $${i + 1}`).join(', ')}
     WHERE id = $${fields.length + 1}
     RETURNING ${COLUMNS}`,
    [...fields.map((field) => changes[field]), id]
  );
};

/** La recompensa no se borra: deja de ofrecerse */
const deactivate = (id) => one(`UPDATE recompensas SET disponible = false WHERE id = $1 RETURNING ${COLUMNS}`, [id]);

const decrementStock = (id, db) => db.query('UPDATE recompensas SET stock = stock - 1 WHERE id = $1', [id]);

const count = () =>
  one(
    `SELECT COUNT(*) AS total_recompensas, COUNT(*) FILTER (WHERE disponible) AS recompensas_activas FROM recompensas`
  );

module.exports = { findAvailable, findById, findCategories, insert, update, deactivate, decrementStock, count };
