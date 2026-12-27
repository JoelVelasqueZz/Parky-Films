const { one, many } = require('../../shared/db');

const BALANCE = 'puntos_actuales, total_ganados, total_usados, fecha_actualizacion';

const findBalance = (userId) => one(`SELECT ${BALANCE} FROM puntos_usuario WHERE usuario_id = $1`, [userId]);

const createBalance = (userId) => one(
  `INSERT INTO puntos_usuario (usuario_id, puntos_actuales, total_ganados, total_usados)
   VALUES ($1, 0, 0, 0)
   ON CONFLICT (usuario_id) DO NOTHING
   RETURNING ${BALANCE}`,
  [userId]
);

const addToBalance = (userId, points) => one(
  `UPDATE puntos_usuario
   SET puntos_actuales = puntos_actuales + $2, total_ganados = total_ganados + $2, fecha_actualizacion = CURRENT_TIMESTAMP
   WHERE usuario_id = $1
   RETURNING ${BALANCE}`,
  [userId, points]
);

const subtractFromBalance = (userId, points) => one(
  `UPDATE puntos_usuario
   SET puntos_actuales = puntos_actuales - $2, total_usados = total_usados + $2, fecha_actualizacion = CURRENT_TIMESTAMP
   WHERE usuario_id = $1
   RETURNING ${BALANCE}`,
  [userId, points]
);

/** `type` es 'ganancia' o 'uso' */
const insertTransaction = ({ userId, type, points, concept, before, after, metadata }) => one(
  `INSERT INTO transacciones_puntos (usuario_id, tipo, puntos, concepto, puntos_anteriores, puntos_nuevos, metadata)
   VALUES ($1, $2, $3, $4, $5, $6, $7)
   RETURNING id`,
  [userId, type, points, concept, before, after, metadata ? JSON.stringify(metadata) : null]
);

const findTransactions = (userId, limit, offset) => many(
  `SELECT id, tipo, puntos, concepto, puntos_anteriores, puntos_nuevos, metadata, fecha
   FROM transacciones_puntos
   WHERE usuario_id = $1
   ORDER BY fecha DESC
   LIMIT $2 OFFSET $3`,
  [userId, limit, offset]
);

const hasWelcomePoints = async (userId) => Boolean(await one(
  "SELECT 1 FROM transacciones_puntos WHERE usuario_id = $1 AND metadata->>'tipo' = 'bienvenida' LIMIT 1",
  [userId]
));

module.exports = {
  findBalance, createBalance, addToBalance, subtractFromBalance, insertTransaction, findTransactions, hasWelcomePoints
};
