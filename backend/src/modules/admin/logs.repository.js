const { one, many } = require('../../shared/db');

const activity = (limit, offset) =>
  many(
    `SELECT tipo, descripcion, fecha, icono, color
     FROM vista_actividad_reciente
     ORDER BY fecha DESC
     LIMIT $1 OFFSET $2`,
    [limit, offset]
  );

const orders = (limit) =>
  many(
    `SELECT id, total, estado, nombre_cliente, email_cliente, metodo_pago, fecha_creacion, fecha_actualizacion,
       CASE estado
         WHEN 'completada' THEN 'success'
         WHEN 'pendiente' THEN 'warning'
         WHEN 'cancelada' THEN 'danger'
         ELSE 'secondary'
       END AS color_estado
     FROM ordenes
     ORDER BY fecha_creacion DESC
     LIMIT $1`,
    [limit]
  );

const users = (limit) =>
  many(
    `SELECT id, nombre, email, role, is_active, fecha_registro,
       CASE WHEN is_active = true THEN 'success' ELSE 'secondary' END AS color_estado
     FROM usuarios
     ORDER BY fecha_registro DESC
     LIMIT $1`,
    [limit]
  );

const latestAlerts = () =>
  many(`SELECT id, tipo AS modulo, mensaje, severidad, revisada, fecha_creacion AS timestamp
        FROM alertas_sistema
        ORDER BY fecha_creacion DESC
        LIMIT 50`);

const stats = () =>
  one(`SELECT
         (SELECT COUNT(*) FROM usuarios WHERE is_active = true) AS usuarios_activos,
         (SELECT COUNT(*) FROM ordenes WHERE estado = 'completada' AND DATE(fecha_creacion) = CURRENT_DATE)
           AS ordenes_hoy,
         (SELECT COUNT(*) FROM ordenes WHERE estado = 'pendiente') AS ordenes_pendientes,
         (SELECT COALESCE(SUM(total), 0) FROM ordenes
           WHERE estado = 'completada' AND DATE(fecha_creacion) = CURRENT_DATE) AS ingresos_hoy,
         (SELECT COUNT(*) FROM peliculas WHERE activo = true) AS peliculas_activas,
         (SELECT COUNT(*) FROM funciones_cine WHERE activo = true AND fecha >= CURRENT_DATE) AS funciones_activas`);

module.exports = { activity, orders, users, latestAlerts, stats };
