const { one, many } = require('../../shared/db');

const countByUser = async (userId, rewardId, db) =>
  (
    await one('SELECT COUNT(*) AS total FROM canjes_recompensas WHERE usuario_id = $1 AND recompensa_id = $2', [
      userId,
      rewardId
    ], db)
  ).total;

const insert = ({ userId, rewardId, code, points, expiresAt, metadata }, db) =>
  one(
    `INSERT INTO canjes_recompensas (usuario_id, recompensa_id, codigo_canje, puntos_usados, fecha_expiracion, metadata)
   VALUES ($1, $2, $3, $4, $5, $6)
   RETURNING id, codigo_canje, puntos_usados, fecha_expiracion`,
    [userId, rewardId, code, points, expiresAt, JSON.stringify(metadata)],
    db
  );

const findByUser = (userId, includeUsed) =>
  many(
    `SELECT cr.id, cr.codigo_canje, cr.usado, cr.fecha_canje, cr.fecha_expiracion, cr.fecha_uso,
          r.id AS recompensa_id, r.nombre, r.descripcion, r.categoria, r.tipo, r.valor, r.imagen
   FROM canjes_recompensas cr
   LEFT JOIN recompensas r ON cr.recompensa_id = r.id
   WHERE cr.usuario_id = $1 ${includeUsed ? '' : 'AND cr.usado = false'}
   ORDER BY cr.fecha_canje DESC`,
    [userId]
  );

/** El canje con ese código, si es del usuario (el personal del cine ve cualquiera) */
const findByCode = (code, userId, isAdmin) =>
  one(
    `SELECT cr.usado, cr.fecha_expiracion, cr.fecha_uso, r.nombre
       FROM canjes_recompensas cr LEFT JOIN recompensas r ON r.id = cr.recompensa_id
      WHERE cr.codigo_canje = $1 AND (cr.usuario_id = $2 OR $3)`,
    [code, userId, isAdmin]
  );

const markUsed = (code) =>
  one(
    `UPDATE canjes_recompensas SET usado = true, fecha_uso = CURRENT_TIMESTAMP
   WHERE codigo_canje = $1 AND usado = false
   RETURNING codigo_canje, fecha_uso`,
    [code]
  );

const count = () =>
  one('SELECT COUNT(*) AS total_canjes, COALESCE(SUM(puntos_usados), 0) AS puntos_canjeados FROM canjes_recompensas');

module.exports = { countByUser, insert, findByUser, findByCode, markUsed, count };
