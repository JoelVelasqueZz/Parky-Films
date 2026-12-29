const { query, one, many } = require('../../shared/db');

// El hash nunca sale en un listado; solo se sabe si la cuenta tiene contraseña
const COLUMNS = `id, nombre, email, role, avatar, is_active, fecha_registro, fecha_actualizacion, oauth_provider,
  password_hash IS NOT NULL AS tiene_password`;

const findAll = () => many(`SELECT ${COLUMNS} FROM usuarios WHERE eliminada_en IS NULL ORDER BY fecha_registro DESC`);

/** Sin `includeInactive`, una cuenta desactivada es como si no existiera */
const findById = (id, { includeInactive = false } = {}) =>
  one(`SELECT ${COLUMNS} FROM usuarios WHERE id = $1 AND eliminada_en IS NULL AND (is_active = true OR $2)`, [id, includeInactive]);

// El correo no distingue mayúsculas. Si hay cuentas antiguas que solo difieren en eso, gana la escrita igual
const findByEmail = (email) =>
  one(
    `SELECT id, nombre, email, password_hash, role, avatar, is_active, fecha_registro, oauth_provider
     FROM usuarios
     WHERE LOWER(email) = $2 AND is_active = true
     ORDER BY email = $1 DESC, id
     LIMIT 1`,
    [email, email.toLowerCase()]
  );

/** ¿Está en uso el correo, sin distinguir mayúsculas? Cuenta también las cuentas desactivadas */
const emailExists = async (email, excludeId = null) => {
  const { rowCount } = await query(
    'SELECT 1 FROM usuarios WHERE LOWER(email) = LOWER($1) AND ($2::int IS NULL OR id <> $2)',
    [email, excludeId]
  );
  return rowCount > 0;
};

const insert = ({ nombre, email, passwordHash, avatar, role }) =>
  one(
    `INSERT INTO usuarios (nombre, email, password_hash, role, avatar, is_active)
     VALUES ($1, $2, $3, $4, $5, true)
     RETURNING id, nombre, email, role, avatar, is_active, fecha_registro`,
    [nombre, email, passwordHash, role, avatar]
  );

// Desde aquí, `db` es la transacción en curso

const findByGoogleId = (providerId, db) =>
  one(
    "SELECT id, is_active FROM usuarios WHERE oauth_provider = 'google' AND oauth_provider_id = $1",
    [providerId],
    db
  );

const lockByEmail = (db, email) =>
  one(
    `SELECT id, is_active, oauth_provider_id, password_hash IS NOT NULL AS tiene_password
     FROM usuarios WHERE LOWER(email) = $1
     ORDER BY is_active DESC, email = $1 DESC, id LIMIT 1 FOR UPDATE`,
    [email.toLowerCase()],
    db
  );

const insertFromGoogle = (db, { nombre, email, avatar, providerId }) =>
  one(
    `INSERT INTO usuarios (nombre, email, role, avatar, is_active, oauth_provider, oauth_provider_id)
     VALUES ($1, $2, 'cliente', $3, true, 'google', $4) RETURNING id`,
    [nombre, email, avatar, providerId],
    db
  );

/** Enlaza la cuenta con Google y le quita la contraseña */
const linkGoogle = (db, id, providerId) =>
  db.query(
    `UPDATE usuarios SET oauth_provider = 'google', oauth_provider_id = $1, password_hash = NULL,
       fecha_actualizacion = CURRENT_TIMESTAMP
     WHERE id = $2`,
    [providerId, id]
  );

// Bloquear a los administradores impide que dos cambios a la vez dejen al sitio sin ninguno
const lockActiveAdmins = (db) =>
  many("SELECT id FROM usuarios WHERE role = 'admin' AND is_active = true ORDER BY id FOR UPDATE", [], db);

const lockById = (db, id) =>
  one('SELECT nombre, email, avatar, role, is_active, password_hash FROM usuarios WHERE id = $1 AND eliminada_en IS NULL FOR UPDATE', [id], db);

// El vínculo con Google era del correo anterior: si quedara, su dueño seguiría entrando
const save = (db, id, { nombre, email, avatar, role, isActive }, { unlinkGoogle }) =>
  one(
    `UPDATE usuarios
     SET nombre = $1, email = $2, avatar = $3, role = $4, is_active = $5, fecha_actualizacion = CURRENT_TIMESTAMP,
       oauth_provider = CASE WHEN $7 THEN NULL ELSE oauth_provider END,
       oauth_provider_id = CASE WHEN $7 THEN NULL ELSE oauth_provider_id END
     WHERE id = $6
     RETURNING ${COLUMNS}`,
    [nombre, email, avatar, role, isActive, id, unlinkGoogle],
    db
  );

const setPassword = (db, id, passwordHash) =>
  db.query('UPDATE usuarios SET password_hash = $1, fecha_actualizacion = CURRENT_TIMESTAMP WHERE id = $2', [
    passwordHash,
    id
  ]);

/** Cambia la contraseña solo si sigue siendo la que se comprobó. Devuelve si la cambió */
const replacePassword = async (db, id, passwordHash, previousHash) => {
  const { rowCount } = await db.query(
    `UPDATE usuarios SET password_hash = $1, fecha_actualizacion = CURRENT_TIMESTAMP
     WHERE id = $2 AND is_active = true AND password_hash = $3`,
    [passwordHash, id, previousHash]
  );
  return rowCount > 0;
};

module.exports = {
  findAll,
  findById,
  findByEmail,
  emailExists,
  insert,
  findByGoogleId,
  lockByEmail,
  insertFromGoogle,
  linkGoogle,
  lockActiveAdmins,
  lockById,
  save,
  setPassword,
  replacePassword
};
