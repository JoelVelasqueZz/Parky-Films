const express = require('express');
const router = express.Router();
require('../../shared/middleware/validators').validarParametros(router);
const controller = require('./rewards.controller');
const { authenticateToken, requireAdmin } = require('../auth/auth.middleware');
const validation = require('../../shared/middleware/validation');
const { createRules, updateRules, redemptionListRules, codeRules } = require('./rewards.validation');

router.get('/', authenticateToken, controller.getRewards);
router.get('/categories', authenticateToken, controller.getCategories);
router.get('/my/redemptions', authenticateToken, redemptionListRules, validation, controller.getMyRedemptions);
router.get('/admin/stats', authenticateToken, requireAdmin, controller.getStats);

router.post('/redeem/:id', authenticateToken, controller.redeem);
router.patch('/use/:codigo', authenticateToken, codeRules, validation, controller.useCode);

router.post('/', authenticateToken, requireAdmin, createRules, validation, controller.create);
router.put('/:id', authenticateToken, requireAdmin, updateRules, validation, controller.update);
router.delete('/:id', authenticateToken, requireAdmin, controller.remove);

module.exports = router;
