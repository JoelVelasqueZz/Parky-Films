/** Eliminar la cuenta: se borra lo personal y las compras se conservan sin identificar a nadie */
const deletion = require('./deletion.repository');
const users = require('../users/users.repository');
const holds = require('../holds/holds.repository');
const password = require('../auth/password');
const { transaction } = require('../../shared/db');
const { badRequest, conflict, unauthorized } = require('../../shared/errors');

const DELETED = [
  'Tu nombre, apellido, correo, teléfono, documento y fecha de nacimiento.',
  'Tu contraseña, el vínculo con Google y tus sesiones abiertas.',
  'Las tarjetas de prueba, los datos de facturación, tus favoritas y tu historial.',
  'Tus solicitudes a soporte, y tu nombre, correo, teléfono y datos de facturación en las compras.'
];

const KEPT = [
  'Las compras, con su fecha, importe y productos, sin tu nombre ni tus datos.',
  'Tus reseñas y comentarios, firmados como «Cuenta eliminada».',
  'La fecha en que aceptaste los términos.',
  'Las copias de seguridad hechas antes de hoy.'
];

/** `confirmacion` sustituye a la contraseña en las cuentas que solo entran con Google */
const remove = async (userId, { password: typed, confirmacion } = {}) => {
  await transaction(async (db) => {
    // Los administradores primero, en el mismo orden que al cambiar un rol
    const admins = await users.lockActiveAdmins(db);
    await holds.lockUser(userId, db);
    const user = await deletion.lockUser(userId, db);

    if (user.passwordHash) {
      // Sin escribirla no es una sesión vencida: es un formulario incompleto
      if (typeof typed !== 'string' || !typed) throw badRequest('Escribe tu contraseña para confirmar', 'PASSWORD_REQUIRED');
      if (!(await password.verifyPassword(typed, user.passwordHash))) {
        throw unauthorized('Contraseña incorrecta', 'WRONG_PASSWORD');
      }
    } else if (confirmacion !== 'ELIMINAR') {
      throw badRequest('Escribe ELIMINAR para confirmar', 'CONFIRMATION_REQUIRED');
    }
    if (user.role === 'admin' && admins.length <= 1) {
      throw conflict('Eres el único administrador: nombra otro antes de eliminar tu cuenta', 'LAST_ADMIN');
    }
    if (await deletion.inUse(userId, db)) {
      throw conflict(
        'Todavía tienes entradas por usar, un pedido del bar por retirar o un pago sin terminar. Úsalos o cancélalos primero',
        'ACCOUNT_IN_USE'
      );
    }
    await deletion.anonymize(userId, user.email, db);
  });
  return { borrado: DELETED, queda: KEPT };
};

module.exports = { remove, DELETED, KEPT };
