const express = require('express');
const router = express.Router();
const controller = require('./logs.controller');
const { authenticateToken, requireAdmin } = require('../auth/auth.middleware');
const { asyncHandler } = require('../../shared/middleware/error-handler');

router.use(authenticateToken, requireAdmin);

router.get('/activity', asyncHandler(controller.getRecentActivity));
router.get('/orders', asyncHandler(controller.getOrderLogs));
router.get('/users', asyncHandler(controller.getUserLogs));
router.get('/errors', asyncHandler(controller.getErrorLogs));
router.get('/stats', asyncHandler(controller.getSystemStats));

module.exports = router;
