const express = require('express');
const router = express.Router();
const stats = require('./stats.controller');
const system = require('./system.controller');
const config = require('./config.controller');
const { authenticateToken, requireAdmin } = require('../auth/auth.middleware');
const { asyncHandler } = require('../../shared/middleware/error-handler');

router.use(authenticateToken, requireAdmin);

router.get('/stats', asyncHandler(stats.getDashboard));
router.get('/bar-stats', asyncHandler(stats.getBar));

// Métricas, alertas y auditoría
router.get('/system/metrics', asyncHandler(system.getMetrics));
router.get('/system/alerts', asyncHandler(system.getAlerts));
router.post('/system/alerts/mark-reviewed', asyncHandler(system.markAlertsReviewed));
router.get('/system/alerts/summary', asyncHandler(system.getAlertsSummary));
router.get('/system/stats', asyncHandler(system.getStats));
router.get('/system/test-triggers', asyncHandler(system.testTriggers));

// Ajustes (tabla configuracion_sistema)
router.get('/config', asyncHandler(config.getAll));
router.put('/config/:clave', asyncHandler(config.update));

module.exports = router;
