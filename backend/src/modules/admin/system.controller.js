const system = require('./system.repository');
const { badRequest } = require('../../shared/errors');
const { esEntero } = require('../../shared/middleware/validators');

const getMetrics = async (req, res) => res.json({ data: await system.metrics() });

const getAlerts = async (req, res) => {
  const { page = 1, limit = 20, severidad, revisada } = req.query;
  const data = await system.alerts({ severidad, revisada, limit, offset: (page - 1) * limit });
  res.json({ data, pagination: { page: parseInt(page), limit: parseInt(limit), total: data.length } });
};

const markAlertsReviewed = async (req, res) => {
  const { alertIds } = req.body;
  if (!Array.isArray(alertIds) || alertIds.length === 0 || !alertIds.every((id) => esEntero(id))) {
    const message = 'Se requiere un array de IDs de alertas';
    throw badRequest(message, 'INVALID_DATA', [{ field: 'alertIds', message }]);
  }
  res.json({ data: { updatedCount: await system.markReviewed(alertIds) } });
};

const getAlertsSummary = async (req, res) => res.json({ data: await system.alertsBySeverity() });

const getStats = async (req, res) => {
  const [metricas, alertasSemana, actividadSemana] = await Promise.all([
    system.metrics(),
    system.weeklyAlerts(),
    system.weeklyChanges()
  ]);
  res.json({ data: { metricas, alertasSemana, actividadSemana } });
};

/** Comprueba que las funciones y los disparadores de la base existen */
const testTriggers = async (req, res) => {
  const [funciones, triggers, metricas] = await Promise.all([
    system.triggerFunctions(),
    system.triggers(),
    system.metrics()
  ]);
  res.json({
    data: {
      funcionesActivas: funciones.length,
      triggersActivos: triggers.length,
      metricasFuncionando: Boolean(metricas),
      funciones,
      triggers: triggers.map((t) => `${t.triggerName} en ${t.eventObjectTable}`)
    }
  });
};

module.exports = { getMetrics, getAlerts, markAlertsReviewed, getAlertsSummary, getStats, testTriggers };
