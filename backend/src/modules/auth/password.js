const bcrypt = require('bcryptjs');

// Reglas de una contraseña nueva. Las que ya existen siguen sirviendo aunque sean más cortas.
const MINIMO = 8;
const MAXIMO_BYTES = 72; // bcrypt ignora lo que pase de aquí
const RONDAS = 12;

// Hash que no corresponde a ninguna contraseña. Se compara con él cuando la cuenta no existe o no tiene
// contraseña, para que el acceso tarde lo mismo y no revele qué correos están registrados
const HASH_DE_RELLENO = '$2a$12$uqUjW6Ur2rCcK.vloCqg/eWmdpGlbNGOKjQS2tGpNb/bewDHW8yya';

/** Devuelve el motivo si la contraseña no sirve, o null si es válida */
function errorDeContrasena(valor) {
  if (typeof valor !== 'string' || valor.length < MINIMO) {
    return `La contraseña debe tener al menos ${MINIMO} caracteres`;
  }
  if (Buffer.byteLength(valor) > MAXIMO_BYTES) {
    return `La contraseña es demasiado larga: usa hasta ${MAXIMO_BYTES} caracteres`;
  }
  return null;
}

const hashPassword = (password) => bcrypt.hash(password, RONDAS);

const verifyPassword = async (password, hash) => {
  if (typeof password !== 'string') return false;
  const matches = await bcrypt.compare(password, hash || HASH_DE_RELLENO);
  return matches && Boolean(hash);
};

module.exports = { errorDeContrasena, hashPassword, verifyPassword };
