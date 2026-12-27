const { query, transaction } = require('../config/database');
const bcrypt = require('bcryptjs');
const Sesion = require('./Sesion');

// Hash de una contraseña aleatoria que nadie conoce. Se compara contra él cuando no hay cuenta,
// para que un login fallido tarde lo mismo exista o no el correo.
const HASH_DE_RELLENO = '$2a$12$uqUjW6Ur2rCcK.vloCqg/eWmdpGlbNGOKjQS2tGpNb/bewDHW8yya';

const COLUMNAS = `id, nombre, email, role, avatar, is_active, fecha_registro, fecha_actualizacion, oauth_provider,
  password_hash IS NOT NULL AS tiene_password`;

const rechazo = (status, mensaje) => Object.assign(new Error(mensaje), { status });

class User {
  // Crear un nuevo usuario (tradicional)
  static async create(userData) {
    const {
      nombre,
      email,
      password,
      avatar,
      role = 'cliente'
    } = userData;

    // Encriptar la contraseña
    const saltRounds = 12;
    const password_hash = await bcrypt.hash(password, saltRounds);

    const sql = `
      INSERT INTO usuarios (
        nombre, email, password_hash, role, avatar, is_active
      ) 
      VALUES ($1, $2, $3, $4, $5, true)
      RETURNING id, nombre, email, role, avatar, is_active, fecha_registro
    `;

    const values = [nombre, email, password_hash, role, avatar];

    const result = await query(sql, values);
    return result.rows[0];
  }

  /**
   * Cuenta que corresponde a un usuario de Google: { id, contrasenaAnulada } o { motivo } si no puede entrar.
   * Si el correo ya tiene cuenta y Google lo da por verificado, la enlaza. Quien la creó pudo no ser el dueño del
   * correo: por eso anula la contraseña, los enlaces de recuperación y las sesiones abiertas.
   */
  static async entrarConGoogle({ providerId, email, verificado, nombre, avatar }) {
    return transaction(async (db) => {
      const { rows: [enlazada] } = await db.query(
        "SELECT id, is_active FROM usuarios WHERE oauth_provider = 'google' AND oauth_provider_id = $1", [providerId]);
      if (enlazada) return enlazada.is_active ? { id: enlazada.id } : { motivo: 'cuenta_inactiva' };

      if (!email || !verificado) return { motivo: 'correo_sin_verificar' };

      const { rows: [existente] } = await db.query(`
        SELECT id, is_active, oauth_provider_id, password_hash IS NOT NULL AS tiene_password
        FROM usuarios WHERE LOWER(email) = $1
        ORDER BY is_active DESC, email = $1 DESC, id LIMIT 1 FOR UPDATE
      `, [email.toLowerCase()]);

      if (!existente) {
        const { rows: [nueva] } = await db.query(`
          INSERT INTO usuarios (nombre, email, role, avatar, is_active, oauth_provider, oauth_provider_id)
          VALUES ($1, $2, 'cliente', $3, true, 'google', $4) RETURNING id
        `, [(nombre || email.split('@')[0]).slice(0, 255), email.toLowerCase(), avatar || null, providerId]);
        return { id: nueva.id };
      }

      if (!existente.is_active) return { motivo: 'cuenta_inactiva' };
      if (existente.oauth_provider_id) return { motivo: 'otra_cuenta_google' };

      await db.query(`
        UPDATE usuarios SET oauth_provider = 'google', oauth_provider_id = $1, password_hash = NULL,
          fecha_actualizacion = CURRENT_TIMESTAMP
        WHERE id = $2
      `, [providerId, existente.id]);
      await Sesion.cerrarTodas(db, existente.id);
      await db.query('UPDATE password_reset_tokens SET used = true WHERE usuario_id = $1 AND used = false', [existente.id]);
      return { id: existente.id, contrasenaAnulada: existente.tiene_password };
    });
  }

  // Obtener todos los usuarios, también los desactivados
  static async findAll() {
    const result = await query(`SELECT ${COLUMNAS} FROM usuarios ORDER BY fecha_registro DESC`);
    return result.rows;
  }

  // Buscar usuario por email (para entrar con contraseña). Una cuenta de Google no tiene hasta que crea una.
  // Sin distinguir mayúsculas: las cuentas antiguas pueden tenerlas. Las minúsculas se calculan aquí, igual que en el
  // límite de intentos: PostgreSQL convierte "İ" en "i" y JavaScript no, y así se podría esquivar
  static async findByEmail(email) {
    const sql = `
      SELECT id, nombre, email, password_hash, role, avatar, is_active, fecha_registro, oauth_provider
      FROM usuarios 
      WHERE LOWER(email) = $2 AND is_active = true
      ORDER BY email = $1 DESC, id
      LIMIT 1
    `;

    const result = await query(sql, [email, email.toLowerCase()]);
    return result.rows[0];
  }

  // Buscar usuario por ID. Los desactivados solo si se piden
  static async findById(id, { inactivos = false } = {}) {
    const result = await query(`SELECT ${COLUMNAS} FROM usuarios WHERE id = $1 AND (is_active = true OR $2)`, [id, inactivos]);
    return result.rows[0];
  }

  // Verificar contraseña
  static async verifyPassword(plainPassword, hashedPassword) {
    if (typeof plainPassword !== 'string') return false;
    const coincide = await bcrypt.compare(plainPassword, hashedPassword || HASH_DE_RELLENO);
    return coincide && Boolean(hashedPassword);
  }

  /**
   * Cambia los datos indicados de una cuenta (nombre, email, avatar, role, is_active). Desactivarla cierra sus sesiones.
   * No permite quedarse sin administradores activos: bloquea sus filas para que dos cambios simultáneos no lo consigan.
   * Con `passwordHash`, solo cambia si la contraseña sigue siendo la que se comprobó.
   */
  static async cambiar(id, cambios, { passwordHash = null } = {}) {
    try {
      return await transaction(async (db) => {
        let administradores = [];
        if (cambios.role !== undefined || cambios.is_active !== undefined) {
          ({ rows: administradores } = await db.query(
            "SELECT id FROM usuarios WHERE role = 'admin' AND is_active = true ORDER BY id FOR UPDATE"));
        }

        const { rows: [actual] } = await db.query(
          'SELECT nombre, email, avatar, role, is_active, password_hash FROM usuarios WHERE id = $1 FOR UPDATE', [id]);
        if (!actual) return null;
        const { password_hash: hashActual } = actual;
        delete actual.password_hash;
        if (passwordHash && hashActual !== passwordHash) throw rechazo(409, 'Tu contraseña cambió mientras guardabas. Inténtalo de nuevo.');

        const nuevo = { ...actual };
        for (const clave of Object.keys(actual)) if (cambios[clave] !== undefined) nuevo[clave] = cambios[clave];

        const mandaba = actual.role === 'admin' && actual.is_active;
        const manda = nuevo.role === 'admin' && nuevo.is_active;
        if (mandaba && !manda && administradores.length <= 1) {
          throw rechazo(409, 'Debe quedar al menos un administrador activo');
        }

        const { rows } = await db.query(`
          UPDATE usuarios
          SET nombre = $1, email = $2, avatar = $3, role = $4, is_active = $5, fecha_actualizacion = CURRENT_TIMESTAMP,
            -- El vínculo con Google era del correo anterior: si quedara, su dueño seguiría entrando
            oauth_provider = CASE WHEN $7 THEN NULL ELSE oauth_provider END,
            oauth_provider_id = CASE WHEN $7 THEN NULL ELSE oauth_provider_id END
          WHERE id = $6
          RETURNING ${COLUMNAS}
        `, [nuevo.nombre, nuevo.email, nuevo.avatar, nuevo.role, nuevo.is_active, id, nuevo.email !== actual.email]);

        if (!nuevo.is_active) await Sesion.cerrarTodas(db, id);
        // Un enlace enviado al correo anterior no debe seguir abriendo la cuenta
        if (!nuevo.is_active || nuevo.email !== actual.email) {
          await db.query('UPDATE password_reset_tokens SET used = true WHERE usuario_id = $1 AND used = false', [id]);
        }
        return rows[0];
      });
    } catch (error) {
      if (error.code === '23505') throw rechazo(409, 'Ese correo no está disponible');
      throw error;
    }
  }

  /**
   * Cambiar contraseña. Cierra las demás sesiones y anula los enlaces de recuperación pendientes.
   * No hace nada si la contraseña ya no es la comprobada: la recuperación pudo cambiarla mientras tanto.
   */
  static async updatePassword(id, newPassword, { passwordHash, sesionActual }) {
    const password_hash = await bcrypt.hash(newPassword, 12);

    return transaction(async (db) => {
      const { rows } = await db.query(`
        UPDATE usuarios
        SET password_hash = $1, fecha_actualizacion = CURRENT_TIMESTAMP
        WHERE id = $2 AND is_active = true AND password_hash = $3
        RETURNING id
      `, [password_hash, id, passwordHash]);
      if (!rows[0]) return undefined;

      await Sesion.cerrarTodas(db, id, sesionActual);
      await db.query('UPDATE password_reset_tokens SET used = true WHERE usuario_id = $1 AND used = false', [id]);
      return rows[0];
    });
  }

  // Verificar si email ya existe. Cuenta también las cuentas desactivadas: conservan su correo
  static async emailExists(email, excludeId = null) {
    const { rowCount } = await query(
      'SELECT 1 FROM usuarios WHERE LOWER(email) = LOWER($1) AND ($2::int IS NULL OR id <> $2)', [email, excludeId]);
    return rowCount > 0;
  }

  // Obtener estadísticas de usuarios
  static async getStats() {
    const sql = `
      SELECT 
        COUNT(*) as total_usuarios,
        COUNT(CASE WHEN role = 'admin' THEN 1 END) as total_admins,
        COUNT(CASE WHEN role = 'cliente' THEN 1 END) as total_clientes,
        COUNT(CASE WHEN is_active = true THEN 1 END) as usuarios_activos,
        COUNT(CASE WHEN is_active = false THEN 1 END) as usuarios_inactivos,
        COUNT(CASE WHEN oauth_provider IS NOT NULL THEN 1 END) as usuarios_oauth,
        COUNT(CASE WHEN oauth_provider IS NULL THEN 1 END) as usuarios_tradicionales
      FROM usuarios
    `;

    const result = await query(sql);
    return result.rows[0];
  }

  // Búsqueda de usuarios
  static async search(searchTerm) {
    const sql = `
      SELECT id, nombre, email, role, avatar, is_active, fecha_registro, oauth_provider
      FROM usuarios   
      WHERE is_active = true 
      AND (nombre ILIKE $1 OR email ILIKE $1)
      ORDER BY nombre
    `;

    const searchPattern = `%${searchTerm}%`;
    const result = await query(sql, [searchPattern]);
    return result.rows;
  }
}

module.exports = User; 