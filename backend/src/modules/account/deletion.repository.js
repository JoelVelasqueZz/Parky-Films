const { one } = require('../../shared/db');
const { DEFAULT_MINUTES } = require('../showtimes/showtimes.repository');

/** Entradas por usar, snacks por retirar, pagos o devoluciones sin terminar */
const inUse = async (userId, db) =>
  (
    await one(
      `SELECT
         EXISTS (
           SELECT 1 FROM ordenes o
             JOIN orden_items_peliculas i ON i.orden_id = o.id
             JOIN funciones_cine f ON f.id = i.funcion_id
             JOIN peliculas m ON m.id = f.pelicula_id
            WHERE o.usuario_id = $1 AND o.estado = 'completada'
              -- Una función cancelada con la compra todavía «completada» tiene una devolución pendiente
              AND (f.estado = 'cancelada' OR (
                    f.fecha + f.hora + make_interval(mins => COALESCE(m.duracion_minutos, ${DEFAULT_MINUTES})) > LOCALTIMESTAMP
                    AND NOT EXISTS (SELECT 1 FROM entrada_usos u WHERE u.orden_id = o.id AND u.funcion_id = f.id)))
         )
         OR EXISTS (
           SELECT 1 FROM pedidos_bar p JOIN ordenes o ON o.id = p.orden_id
            WHERE o.usuario_id = $1 AND o.estado = 'completada'
              AND p.estado IN ('pagado', 'preparando', 'listo') AND (p.dia >= CURRENT_DATE OR p.estado = 'preparando'))
         OR EXISTS (SELECT 1 FROM ordenes WHERE usuario_id = $1 AND reembolso_estado = 'pendiente')
         OR EXISTS (SELECT 1 FROM pagos WHERE usuario_id = $1 AND estado = 'en_proceso') AS en_uso`,
      [userId],
      db
    )
  ).enUso;

const lockUser = (userId, db) => one('SELECT email, role, password_hash FROM usuarios WHERE id = $1 FOR UPDATE', [userId], db);

/**
 * Borra o deja sin dueño reconocible cada dato personal. La fila de la cuenta se conserva, anónima,
 * porque las compras apuntan a ella
 */
const anonymize = async (userId, email, db) => {
  const run = (sql, params = [userId]) => db.query(sql, params);

  await run(
    `UPDATE ordenes SET email_cliente = NULL, nombre_cliente = 'Cuenta eliminada', telefono_cliente = NULL,
       facturacion = NULL, paypal_payer_id = NULL,
       metodo_pago = CASE WHEN metodo_pago LIKE '%••%' THEN 'Tarjeta de prueba' ELSE metodo_pago END
     WHERE usuario_id = $1`
  );
  await run("UPDATE pagos SET compra = compra - 'cliente' - 'facturacion' - 'tarjetaGuardada' WHERE usuario_id = $1");
  await run('UPDATE orden_items_bar SET notas = NULL WHERE orden_id IN (SELECT id FROM ordenes WHERE usuario_id = $1)');
  await run('DELETE FROM avisos_pendientes WHERE enviado_en IS NULL AND orden_id IN (SELECT id FROM ordenes WHERE usuario_id = $1)');
  // Un PayPal abierto sin cobrar ya no se podrá cobrar
  await run("UPDATE pagos SET estado = 'cancelado' WHERE usuario_id = $1 AND estado = 'esperando'");

  for (const table of ['tarjetas_guardadas', 'datos_facturacion', 'favoritas', 'historial', 'sesiones']) {
    await run(`DELETE FROM ${table} WHERE usuario_id = $1`);
  }
  await run('DELETE FROM password_reset_tokens WHERE usuario_id = $1 OR LOWER(email) = LOWER($2)', [userId, email]);
  await run('DELETE FROM solicitudes_soporte WHERE usuario_id = $1 OR LOWER(correo) = LOWER($2)', [userId, email]);

  await run(
    `UPDATE usuarios SET nombre = 'Cuenta eliminada', email = 'eliminada-' || id || '@eliminada.invalid',
       password_hash = NULL, avatar = NULL, oauth_provider = NULL, oauth_provider_id = NULL, apellido = NULL,
       telefono = NULL, documento_tipo = NULL, documento = NULL, fecha_nacimiento = NULL,
       acepta_promociones = false, acepta_recomendaciones = false,
       generos_favoritos = '{}', formato_favorito = NULL, is_active = false, role = 'cliente',
       eliminada_en = now(), fecha_actualizacion = CURRENT_TIMESTAMP
     WHERE id = $1`
  );
};

module.exports = { inUse, lockUser, anonymize };
