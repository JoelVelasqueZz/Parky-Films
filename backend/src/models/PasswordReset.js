// src/models/PasswordReset.js
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { query, transaction } = require('../config/database');
const Sesion = require('./Sesion');

// En la base solo queda la huella del token: quien lea la tabla no puede usarla para entrar
const huella = (token) => crypto.createHash('sha256').update(token).digest('hex');

class PasswordReset {

    /**
     * Crear un enlace de un solo uso, válido durante 1 hora. Anula los anteriores.
     * Devuelve null si no hay una cuenta activa con ese correo.
     */
    static async createToken(email, ipAddress = null, userAgent = null) {
        const { rows } = await query(
            `SELECT id, nombre, email FROM usuarios WHERE LOWER(email) = $2 AND is_active = true
             ORDER BY email = $1 DESC, id LIMIT 1`,
            [email, email.toLowerCase()]
        );
        const usuario = rows[0];
        if (!usuario) return null;

        const token = crypto.randomBytes(32).toString('hex');

        await transaction(async (db) => {
            await db.query(
                'UPDATE password_reset_tokens SET used = true WHERE usuario_id = $1 AND used = false',
                [usuario.id]
            );
            await db.query(`
                INSERT INTO password_reset_tokens
                (usuario_id, token, email, expires_at, ip_address, user_agent)
                VALUES ($1, $2, $3, CURRENT_TIMESTAMP + INTERVAL '1 hour', $4, $5)
            `, [usuario.id, huella(token), usuario.email, ipAddress, userAgent]);
        });

        return { token, email: usuario.email, nombre: usuario.nombre };
    }

    /**
     * Devuelve los datos de la cuenta si el token sigue vigente, o null
     */
    static async validateToken(token) {
        const { rows } = await query(`
            SELECT u.email, u.nombre
            FROM password_reset_tokens prt
            JOIN usuarios u ON prt.usuario_id = u.id
            WHERE prt.token = $1
            AND prt.used = false
            AND prt.expires_at > CURRENT_TIMESTAMP
            AND u.is_active = true
        `, [huella(token)]);

        return rows[0] || null;
    }

    /**
     * Gasta el token y cambia la contraseña en una sola operación: dos peticiones a la vez no pueden usar
     * el mismo enlace, y si algo falla el enlace sigue sirviendo. Cierra todas las sesiones. Devuelve false si el token ya no vale.
     */
    static async consumeToken(token, newPassword, ipAddress = null) {
        return transaction(async (db) => {
            const { rows } = await db.query(`
                UPDATE password_reset_tokens prt
                SET used = true, fecha_uso = CURRENT_TIMESTAMP, ip_address = $2
                FROM usuarios u
                WHERE prt.token = $1
                AND prt.used = false
                AND prt.expires_at > CURRENT_TIMESTAMP
                AND u.id = prt.usuario_id
                AND u.is_active = true
                RETURNING prt.usuario_id
            `, [huella(token), ipAddress]);
            if (rows.length === 0) return false;

            await db.query(
                'UPDATE usuarios SET password_hash = $1, fecha_actualizacion = CURRENT_TIMESTAMP WHERE id = $2',
                [await bcrypt.hash(newPassword, 12), rows[0].usuario_id]
            );
            await Sesion.cerrarTodas(db, rows[0].usuario_id);
            return true;
        });
    }
}

module.exports = PasswordReset;
