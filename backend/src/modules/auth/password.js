// Reglas de una contraseña nueva. Las que ya existen siguen sirviendo aunque sean más cortas.
const MINIMO = 8;
const MAXIMO_BYTES = 72; // bcrypt ignora lo que pase de aquí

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

module.exports = { errorDeContrasena };
