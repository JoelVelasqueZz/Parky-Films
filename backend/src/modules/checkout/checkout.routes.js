const express = require('express');
const router = express.Router();
const controller = require('./checkout.controller');
const { authenticateToken } = require('../auth/auth.middleware');
const { esUUID } = require('../../shared/middleware/validators');
const limits = require('../../shared/middleware/limits');
const { badRequest } = require('../../shared/errors');
const { quoteRules, paymentRules } = require('./checkout.validation');

router.param('clave', (req, res, next, key) =>
  next(esUUID(key) ? undefined : badRequest('El valor de "clave" no es válido', 'INVALID_PARAMETER'))
);

router.use(authenticateToken);

router.get('/options', controller.getOptions);
router.post('/quote', quoteRules, controller.getQuote);
router.post('/payments', limits.compra, paymentRules, controller.pay);
router.get('/payments/:clave', controller.getPayment);
router.post('/payments/:clave/capture', controller.capturePayment);
router.post('/payments/:clave/cancel', controller.cancelPayment);

module.exports = router;
