const { one, many } = require('../../shared/db');

const BALANCE = 'puntos_actuales, total_ganados, total_usados, fecha_actualizacion';

const findBalance = (userId, db) => one(`SELECT ${BALANCE} FROM puntos_usuario WHERE usuario_id = $1`, [userId], db);

const createBalance = (userId, db) => one(
  `INSERT INTO puntos_usuario (usuario_id, puntos_actuales, total_ganados, total_usados)
   VALUES ($1, 0, 0, 0)
   ON CONFLICT (usuario_id) DO NOTHING
   RETURNING ${BALANCE}`,
  [userId],
  db
);

/** El saldo, bloqueado hasta el final de la transacción: dos movimientos a la vez no usan los mismos puntos */
const lockBalance = async (userId, db) => {
  await db.query('INSERT INTO puntos_usuario (usuario_id) VALUES ($1) ON CONFLICT (usuario_id) DO NOTHING', [userId]);
  return one(`SELECT ${BALANCE} FROM puntos_usuario WHERE usuario_id = $1 FOR UPDATE`, [userId], db);
};

/** Suma lo que cambia al saldo y a los totales de puntos ganados y usados */
const changeBalance = (userId, { current, earned = 0, used = 0 }, db) => one(
  `UPDATE puntos_usuario
   SET puntos_actuales = puntos_actuales + $2, total_ganados = total_ganados + $3, total_usados = total_usados + $4,
       fecha_actualizacion = CURRENT_TIMESTAMP
   WHERE usuario_id = $1
   RETURNING ${BALANCE}`,
  [userId, current, earned, used],
  db
);

/** `type` es 'ganancia', 'uso', 'devolucion' (vuelven los usados) o 'reverso' (se quitan los ganados) */
const insertTransaction = ({ userId, type, points, concept, before, after, metadata }, db) => one(
  `INSERT INTO transacciones_puntos (usuario_id, tipo, puntos, concepto, puntos_anteriores, puntos_nuevos, metadata)
   VALUES ($1, $2, $3, $4, $5, $6, $7)
   RETURNING id`,
  [userId, type, points, concept, before, after, metadata ? JSON.stringify(metadata) : null],
  db
);

const findTransactions = (userId, limit, offset) => many(
  `SELECT id, tipo, puntos, concepto, puntos_anteriores, puntos_nuevos, metadata, fecha
   FROM transacciones_puntos
   WHERE usuario_id = $1
   ORDER BY fecha DESC
   LIMIT $2 OFFSET $3`,
  [userId, limit, offset]
);

const hasWelcomePoints = async (userId, db) => Boolean(await one(
  "SELECT 1 FROM transacciones_puntos WHERE usuario_id = $1 AND metadata->>'tipo' = 'bienvenida' LIMIT 1",
  [userId],
  db
));

module.exports = {
  findBalance, createBalance, lockBalance, changeBalance, insertTransaction, findTransactions, hasWelcomePoints
};
