const { query, one, many } = require('../../shared/db');

// La función de la base da la hora sin zona: se sustituye por la de ahora, que es la misma
const metrics = async () => {
  const { metricas } = await one('SELECT obtener_metricas_basicas() AS metricas');
  return { ...metricas, ultimaActualizacion: new Date().toISOString() };
};

const alerts = ({ severidad, revisada, limit, offset }) => {
  const conditions = [];
  const params = [];
  if (severidad) conditions.push(`severidad = $${params.push(severidad)}`);
  if (revisada !== undefined) conditions.push(`revisada = $${params.push(revisada === 'true')}`);
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

  return many(
    `SELECT id, tipo, mensaje, severidad, revisada, fecha_creacion, fecha_revision
     FROM alertas_sistema
     ${where}
     ORDER BY fecha_creacion DESC
     LIMIT $${params.push(limit)} OFFSET $${params.push(offset)}`,
    params
  );
};

const markReviewed = async (ids) => (await one('SELECT marcar_alertas_revisadas($1) AS total', [ids])).total;

const alertsBySeverity = () =>
  many(`SELECT severidad, COUNT(*) AS total, COUNT(*) FILTER (WHERE revisada = false) AS pendientes
        FROM alertas_sistema
        GROUP BY severidad
        ORDER BY CASE severidad WHEN 'critica' THEN 1 WHEN 'alta' THEN 2 WHEN 'media' THEN 3 WHEN 'baja' THEN 4 END`);

const weeklyAlerts = () =>
  many(`SELECT tipo, COUNT(*) AS cantidad, MAX(fecha_creacion) AS ultima
        FROM alertas_sistema
        WHERE fecha_creacion >= CURRENT_DATE - INTERVAL '7 days'
        GROUP BY tipo
        ORDER BY cantidad DESC`);

const weeklyChanges = () =>
  many(`SELECT tabla_afectada, COUNT(*) AS cambios
        FROM auditoria_sistema
        WHERE fecha_accion >= CURRENT_DATE - INTERVAL '7 days'
        GROUP BY tabla_afectada
        ORDER BY cambios DESC`);

const triggerFunctions = async () => {
  const { rows } = await query(`
    SELECT routine_name
    FROM information_schema.routines
    WHERE routine_schema = 'public' AND routine_type = 'FUNCTION'
      AND routine_name IN ('auditoria_simple', 'detectar_critico', 'validaciones_basicas', 'obtener_metricas_basicas')`);
  return rows.map((row) => row.routine_name);
};

const triggers = () =>
  many(`SELECT trigger_name, event_object_table
        FROM information_schema.triggers
        WHERE trigger_schema = 'public'
          AND (trigger_name LIKE '%auditoria%' OR trigger_name LIKE '%deteccion%' OR trigger_name LIKE '%validar%')`);

module.exports = {
  metrics,
  alerts,
  markReviewed,
  alertsBySeverity,
  weeklyAlerts,
  weeklyChanges,
  triggerFunctions,
  triggers
};
