const { query, one } = require('../../shared/db');

// Una sesión sin «recordarme» se cierra además por inactividad
const SIN_ACTIVIDAD = "INTERVAL '2 hours'";

const removeExpired = (userId) =>
  query('DELETE FROM sesiones WHERE usuario_id = $1 AND expira < CURRENT_TIMESTAMP', [userId]);

// Solo crea la sesión si la cuenta sigue como cuando se comprobó: activa, con la misma contraseña o el mismo
// vínculo con Google. FOR SHARE espera a que termine una desactivación o un cambio de contraseña en curso
const insert = (userId, { remember, seconds, passwordHash, googleId }) =>
  one(
    `WITH cuenta AS (
       SELECT id FROM usuarios
       WHERE id = $1 AND is_active = true AND ($4::text IS NULL OR password_hash = $4)
         AND ($5::text IS NULL OR oauth_provider_id = $5)
       FOR SHARE
     )
     INSERT INTO sesiones (usuario_id, recordar, expira)
     SELECT id, $2, CURRENT_TIMESTAMP + make_interval(secs => $3) FROM cuenta
     RETURNING id`,
    [userId, remember, seconds, passwordHash, googleId]
  );

/** La cuenta de una sesión vigente, con `renovar` si hace falta apuntar actividad */
const findUser = (sessionId, userId) =>
  one(
    `SELECT u.id, u.nombre, u.email, u.role, u.avatar, u.fecha_registro, u.oauth_provider,
            u.password_hash IS NOT NULL AS tiene_password,
            s.ultima_actividad < CURRENT_TIMESTAMP - INTERVAL '1 minute' AS renovar
     FROM sesiones s
     JOIN usuarios u ON u.id = s.usuario_id
     WHERE s.id = $1 AND s.usuario_id = $2 AND u.is_active = true
       AND s.expira > CURRENT_TIMESTAMP
       AND (s.recordar OR s.ultima_actividad > CURRENT_TIMESTAMP - ${SIN_ACTIVIDAD})`,
    [sessionId, userId]
  );

const touch = (sessionId) =>
  query('UPDATE sesiones SET ultima_actividad = CURRENT_TIMESTAMP WHERE id = $1', [sessionId]);

const remove = (sessionId) => query('DELETE FROM sesiones WHERE id = $1', [sessionId]);

/** Cierra todas las sesiones de una cuenta, salvo `except`. `db` es la transacción en curso */
const removeAll = (db, userId, except = null) =>
  db.query('DELETE FROM sesiones WHERE usuario_id = $1 AND ($2::uuid IS NULL OR id <> $2)', [userId, except]);

module.exports = { removeExpired, insert, findUser, touch, remove, removeAll };
