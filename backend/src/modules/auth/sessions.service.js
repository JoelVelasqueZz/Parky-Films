const sessions = require('./sessions.repository');
const jwt = require('./jwt');

const HORA = 60 * 60;
const DURACION = { normal: 12 * HORA, recordada: 30 * 24 * HORA };

/** Crea la sesión y devuelve su token, o null si la cuenta cambió desde que se comprobó */
const open = async (userId, { remember = false, passwordHash = null, googleId = null } = {}) => {
  const seconds = remember ? DURACION.recordada : DURACION.normal;
  await sessions.removeExpired(userId);
  const session = await sessions.insert(userId, { remember, seconds, passwordHash, googleId });
  return session ? jwt.generateToken({ id: userId, sesion: session.id }, seconds) : null;
};

/** Devuelve la cuenta de una sesión vigente, o undefined */
const findUser = async (sessionId, userId) => {
  const found = await sessions.findUser(sessionId, userId);
  if (!found) return undefined;
  const { renovar, ...user } = found;
  if (renovar) await sessions.touch(sessionId);
  return user;
};

const close = (sessionId) => sessions.remove(sessionId);

module.exports = { open, findUser, close };
