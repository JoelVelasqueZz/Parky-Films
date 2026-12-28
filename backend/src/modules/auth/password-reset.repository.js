const crypto = require('crypto');
const { one } = require('../../shared/db');

// En la base solo se guarda la huella del token, no el token
const fingerprint = (token) => crypto.createHash('sha256').update(token).digest('hex');

const findActiveUser = (email) =>
  one(
    `SELECT id, nombre, email FROM usuarios WHERE LOWER(email) = $2 AND is_active = true
     ORDER BY email = $1 DESC, id LIMIT 1`,
    [email, email.toLowerCase()]
  );

/** Anula los enlaces pendientes de una cuenta. `db` es la transacción en curso */
const invalidate = (db, userId) =>
  db.query('UPDATE password_reset_tokens SET used = true WHERE usuario_id = $1 AND used = false', [userId]);

const insert = (db, { userId, token, email, ipAddress, userAgent }) =>
  db.query(
    `INSERT INTO password_reset_tokens (usuario_id, token, email, expires_at, ip_address, user_agent)
     VALUES ($1, $2, $3, CURRENT_TIMESTAMP + INTERVAL '1 hour', $4, $5)`,
    [userId, fingerprint(token), email, ipAddress, userAgent]
  );

/** El correo y el nombre de la cuenta de un enlace vigente */
const findValid = (token) =>
  one(
    `SELECT u.email, u.nombre
     FROM password_reset_tokens prt
     JOIN usuarios u ON prt.usuario_id = u.id
     WHERE prt.token = $1 AND prt.used = false AND prt.expires_at > CURRENT_TIMESTAMP AND u.is_active = true`,
    [fingerprint(token)]
  );

/** Marca el enlace como usado. Devuelve la cuenta solo si seguía vigente, así vale una sola vez */
const consume = async (db, token, ipAddress) => {
  const { rows } = await db.query(
    `UPDATE password_reset_tokens prt
     SET used = true, fecha_uso = CURRENT_TIMESTAMP, ip_address = $2
     FROM usuarios u
     WHERE prt.token = $1 AND prt.used = false AND prt.expires_at > CURRENT_TIMESTAMP
       AND u.id = prt.usuario_id AND u.is_active = true
     RETURNING prt.usuario_id`,
    [fingerprint(token), ipAddress]
  );
  return rows[0]?.usuario_id;
};

module.exports = { findActiveUser, invalidate, insert, findValid, consume };
