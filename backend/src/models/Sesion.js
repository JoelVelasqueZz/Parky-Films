const { query } = require('../config/database');
const JWTUtils = require('../utils/jwt');

const HORA = 60 * 60;

// Sin "Mantener la sesión iniciada": 2 horas sin actividad y 12 como máximo. Con ella: 30 días.
const SIN_ACTIVIDAD = "INTERVAL '2 hours'";
const DURACION = { normal: 12 * HORA, recordada: 30 * 24 * HORA };

class Sesion {
  /**
   * Abre una sesión y devuelve su token, o null si la cuenta dejó de estar activa.
   * Con `passwordHash` o `googleId`, solo la abre si la contraseña o el usuario de Google siguen siendo los comprobados. El bloqueo de la fila evita
   * que un cambio de contraseña o una desactivación simultáneos dejen viva una sesión recién creada.
   */
  static async abrir(usuarioId, { recordar = false, passwordHash = null, googleId = null } = {}) {
    const segundos = recordar ? DURACION.recordada : DURACION.normal;

    await query('DELETE FROM sesiones WHERE usuario_id = $1 AND expira < CURRENT_TIMESTAMP', [usuarioId]);
    const { rows } = await query(`
      WITH cuenta AS (
        SELECT id FROM usuarios
        WHERE id = $1 AND is_active = true AND ($4::text IS NULL OR password_hash = $4)
          AND ($5::text IS NULL OR oauth_provider_id = $5)
        FOR SHARE
      )
      INSERT INTO sesiones (usuario_id, recordar, expira)
      SELECT id, $2, CURRENT_TIMESTAMP + make_interval(secs => $3) FROM cuenta
      RETURNING id
    `, [usuarioId, recordar, segundos, passwordHash, googleId]);

    return rows[0] ? JWTUtils.generateToken({ id: usuarioId, sesion: rows[0].id }, segundos) : null;
  }

  /** Usuario de una sesión vigente, con sus datos y su rol actuales. Si no, undefined */
  static async usuario(sesionId, usuarioId) {
    const { rows } = await query(`
      SELECT u.id, u.nombre, u.email, u.role, u.avatar, u.fecha_registro, u.oauth_provider,
             u.password_hash IS NOT NULL AS tiene_password,
             s.ultima_actividad < CURRENT_TIMESTAMP - INTERVAL '1 minute' AS renovar
      FROM sesiones s
      JOIN usuarios u ON u.id = s.usuario_id
      WHERE s.id = $1 AND s.usuario_id = $2 AND u.is_active = true
        AND s.expira > CURRENT_TIMESTAMP
        AND (s.recordar OR s.ultima_actividad > CURRENT_TIMESTAMP - ${SIN_ACTIVIDAD})
    `, [sesionId, usuarioId]);
    if (!rows[0]) return undefined;

    const { renovar, ...usuario } = rows[0];
    // Como mucho una escritura por minuto
    if (renovar) await query('UPDATE sesiones SET ultima_actividad = CURRENT_TIMESTAMP WHERE id = $1', [sesionId]);
    return usuario;
  }

  static async cerrar(sesionId) {
    await query('DELETE FROM sesiones WHERE id = $1', [sesionId]);
  }

  /** Cierra las sesiones de una cuenta dentro de una transacción, salvo la indicada */
  static async cerrarTodas(db, usuarioId, excepto = null) {
    await db.query('DELETE FROM sesiones WHERE usuario_id = $1 AND ($2::uuid IS NULL OR id <> $2)', [usuarioId, excepto]);
  }
}

module.exports = Sesion;
