const users = require('./users.repository');
const sessions = require('../auth/sessions.repository');
const resetTokens = require('../auth/password-reset.repository');
const password = require('../auth/password');
const { transaction } = require('../../shared/db');
const { badRequest, conflict, forbidden, notFound, unauthorized } = require('../../shared/errors');

const userNotFound = () => notFound('Usuario no encontrado', 'USER_NOT_FOUND');
const emailTaken = () => conflict('Ese correo no está disponible', 'EMAIL_TAKEN');

/**
 * Actualiza datos, rol o estado. Desactivar cierra las sesiones de la cuenta, y desactivar o cambiar el correo
 * invalida sus enlaces de recuperación.
 * `passwordHash` es el que se comprobó antes: si ya no es el actual, la cuenta cambió entre tanto
 */
const apply = (id, changes, { passwordHash = null } = {}) =>
  transaction(async (db) => {
    const touchesPermissions = changes.role !== undefined || changes.isActive !== undefined;
    const admins = touchesPermissions ? await users.lockActiveAdmins(db) : [];

    const current = await users.lockById(db, id);
    if (!current) return null;
    const { passwordHash: currentHash, ...before } = current;
    if (passwordHash && currentHash !== passwordHash) {
      throw conflict('Tu contraseña cambió mientras guardabas. Inténtalo de nuevo.', 'PASSWORD_CHANGED');
    }

    const after = { ...before };
    for (const key of Object.keys(before)) if (changes[key] !== undefined) after[key] = changes[key];

    const wasAdmin = before.role === 'admin' && before.isActive;
    const staysAdmin = after.role === 'admin' && after.isActive;
    if (wasAdmin && !staysAdmin && admins.length <= 1) {
      throw conflict('Debe quedar al menos un administrador activo', 'LAST_ADMIN');
    }

    const emailChanged = after.email !== before.email;
    const saved = await users.save(db, id, after, { unlinkGoogle: emailChanged });
    if (!after.isActive) await sessions.removeAll(db, id);
    if (!after.isActive || emailChanged) await resetTokens.invalidate(db, id);
    return saved;
  }).catch((error) => {
    throw error.code === '23505' ? emailTaken() : error;
  });

/** El cambio de una cuenta propia o, si quien lo pide es administrador, la de otra persona */
const update = async (actor, id, { nombre, email, avatar, role, passwordActual }) => {
  const isOwn = actor.id === id;
  const existing = await users.findById(id, { includeInactive: true });
  if (!existing) throw userNotFound();

  if (actor.role !== 'admin' && role && role !== existing.role) {
    throw forbidden('No tienes permisos para cambiar roles');
  }

  let checkedHash = null;
  const changes = { nombre: nombre?.trim(), avatar: avatar ?? undefined, role: role ?? undefined };

  if (email && email.toLowerCase() !== existing.email.toLowerCase()) {
    if (isOwn) {
      // Cambiar el correo propio permite recuperar la contraseña desde él: se exige la contraseña actual
      if (!existing.tienePassword) {
        throw conflict('Para cambiar tu correo, primero crea una contraseña', 'PASSWORD_REQUIRED');
      }
      const { passwordHash } = await users.findByEmail(existing.email);
      if (!(await password.verifyPassword(passwordActual, passwordHash))) {
        throw unauthorized('Escribe tu contraseña actual para cambiar el correo', 'WRONG_PASSWORD');
      }
      checkedHash = passwordHash;
    }
    if (await users.emailExists(email, id)) throw emailTaken();
    changes.email = email.toLowerCase();
  }

  const saved = await apply(id, changes, { passwordHash: checkedHash });
  if (!saved) throw userNotFound();
  return saved;
};

const setStatus = async (actor, id, isActive) => {
  if (actor.id === id) throw badRequest('No puedes desactivar tu propia cuenta', 'OWN_ACCOUNT');
  const saved = await apply(id, { isActive });
  if (!saved) throw userNotFound();
  return saved;
};

/**
 * Cambia la contraseña si sigue siendo la que se comprobó, y cierra las demás sesiones y los enlaces de
 * recuperación. Devuelve si la cambió
 */
const replacePassword = async (id, newPassword, { previousHash, currentSession }) => {
  const passwordHash = await password.hashPassword(newPassword);
  return transaction(async (db) => {
    if (!(await users.replacePassword(db, id, passwordHash, previousHash))) return false;
    await sessions.removeAll(db, id, currentSession);
    await resetTokens.invalidate(db, id);
    return true;
  });
};

module.exports = { findAll: users.findAll, apply, update, setStatus, replacePassword };
