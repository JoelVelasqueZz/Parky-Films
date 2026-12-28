const users = require('../users/users.repository');
const sessions = require('./sessions.repository');
const resetTokens = require('./password-reset.repository');
const { transaction } = require('../../shared/db');

/**
 * Devuelve la cuenta del perfil de Google, creándola o enlazando la que ya tiene ese correo.
 * Si no puede, devuelve `{ motivo }` para que la web lo explique.
 */
const signIn = ({ providerId, email, verificado, nombre, avatar }) =>
  transaction(async (db) => {
    const linked = await users.findByGoogleId(providerId, db);
    if (linked) return linked.isActive ? { id: linked.id } : { motivo: 'cuenta_inactiva' };

    // Para crear o enlazar una cuenta, Google tiene que haber comprobado el correo
    if (!email || !verificado) return { motivo: 'correo_sin_verificar' };

    const existing = await users.lockByEmail(db, email);
    if (!existing) {
      const created = await users.insertFromGoogle(db, {
        nombre: (nombre || email.split('@')[0]).slice(0, 255),
        email: email.toLowerCase(),
        avatar: avatar || null,
        providerId
      });
      return { id: created.id };
    }
    if (!existing.isActive) return { motivo: 'cuenta_inactiva' };
    if (existing.oauthProviderId) return { motivo: 'otra_cuenta_google' };

    // El registro no comprueba el correo: quien creó la cuenta pudo no ser su dueño. Google sí lo comprobó,
    // así que se anulan la contraseña, las sesiones y los enlaces de recuperación que hubiera
    await users.linkGoogle(db, existing.id, providerId);
    await sessions.removeAll(db, existing.id);
    await resetTokens.invalidate(db, existing.id);
    return { id: existing.id, contrasenaAnulada: existing.tienePassword };
  });

module.exports = { signIn };
