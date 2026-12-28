const logs = require('./logs.repository');

const LEVELS = { critica: 'error', alta: 'error', media: 'warning' };

const getRecentActivity = async (req, res) => {
  const { limit = 50, offset = 0 } = req.query;
  const data = await logs.activity(limit, offset);
  res.json({ data, pagination: { limit: parseInt(limit), offset: parseInt(offset), total: data.length } });
};

const getOrderLogs = async (req, res) => res.json({ data: await logs.orders(req.query.limit ?? 20) });

const getUserLogs = async (req, res) => res.json({ data: await logs.users(req.query.limit ?? 20) });

// Los «errores» del panel son las alertas del sistema
const getErrorLogs = async (req, res) => {
  const alerts = await logs.latestAlerts();
  res.json({
    data: alerts.map((alert) => ({
      id: alert.id,
      tipo: alert.severidad.toUpperCase(),
      mensaje: alert.mensaje,
      timestamp: alert.timestamp,
      nivel: LEVELS[alert.severidad] || 'info',
      modulo: alert.modulo,
      revisada: alert.revisada
    }))
  });
};

const getSystemStats = async (req, res) => res.json({ data: await logs.stats() });

module.exports = { getRecentActivity, getOrderLogs, getUserLogs, getErrorLogs, getSystemStats };
