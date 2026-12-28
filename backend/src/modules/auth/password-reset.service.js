const crypto = require('crypto');
const tokens = require('./password-reset.repository');
const sessions = require('./sessions.repository');
const users = require('../users/users.repository');
const mailer = require('./password-reset.email');
const password = require('./password');
const { transaction } = require('../../shared/db');

/** Crea un enlace de un solo uso y anula los anteriores. Devuelve null si el correo no tiene cuenta */
const createToken = async (email, ipAddress = null, userAgent = null) => {
  const user = await tokens.findActiveUser(email);
  if (!user) return null;

  const token = crypto.randomBytes(32).toString('hex');
  await transaction(async (db) => {
    await tokens.invalidate(db, user.id);
    await tokens.insert(db, { userId: user.id, token, email: user.email, ipAddress, userAgent });
  });
  return { token, email: user.email, nombre: user.nombre };
};

const sendLink = async (email, ipAddress, userAgent) => {
  const link = await createToken(email, ipAddress, userAgent);
  if (link) await mailer.send(link);
};

const validateToken = (token) => tokens.findValid(token);

/** Gasta el enlace, cambia la contraseña y cierra las sesiones abiertas. Devuelve false si ya no valía */
const consumeToken = (token, newPassword, ipAddress = null) =>
  transaction(async (db) => {
    const userId = await tokens.consume(db, token, ipAddress);
    if (!userId) return false;
    await users.setPassword(db, userId, await password.hashPassword(newPassword));
    await sessions.removeAll(db, userId);
    return true;
  });

module.exports = { createToken, sendLink, validateToken, consumeToken };
