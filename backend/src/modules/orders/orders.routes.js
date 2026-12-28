const express = require('express');
const router = express.Router();
require('../../shared/middleware/validators').validarParametros(router);
const controller = require('./orders.controller');
const { authenticateToken } = require('../auth/auth.middleware');
const validation = require('../../shared/middleware/validation');
const { listRules, cancelRules } = require('./orders.validation');

router.use(authenticateToken);

router.get('/', listRules, validation, controller.getUserOrders);
router.get('/stats', controller.getOrderStats);
router.get('/tickets', controller.getUpcomingTickets);
router.get('/:orderId', controller.getOrderById);
router.get('/:orderId/cancellation', controller.getCancellation);
router.post('/:orderId/cancel', cancelRules, validation, controller.cancelOrder);

module.exports = router;
