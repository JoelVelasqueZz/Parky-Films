const express = require('express');
const { body } = require('express-validator');
const service = require('./bar-orders.service');
const { authenticateToken, requireStaff } = require('../auth/auth.middleware');
const validation = require('../../shared/middleware/validation');
const limits = require('../../shared/middleware/limits');
const { asyncHandler } = require('../../shared/middleware/error-handler');
const { esUUID, validarParametros } = require('../../shared/middleware/validators');

const router = express.Router();
validarParametros(router);
router.use(authenticateToken);

router.get(
  '/mine',
  asyncHandler(async (req, res) => {
    res.json({ data: await service.findMine(req.user.id) });
  })
);

router.post(
  '/request',
  limits.retiro,
  body('codigo').isString().isLength({ min: 1, max: 20 }).withMessage('Escribe el código de la pantalla del bar'),
  body('ordenId').optional({ nullable: true }).custom(esUUID).withMessage('El pedido no es válido'),
  validation,
  asyncHandler(async (req, res) => {
    res.json({ data: await service.request(req.user.id, req.body.codigo, req.body.ordenId) });
  })
);

router.get(
  '/screen',
  requireStaff,
  asyncHandler(async (req, res) => {
    res.json({ data: await service.screen() });
  })
);

router.get(
  '/',
  requireStaff,
  asyncHandler(async (req, res) => {
    res.json({ data: await service.findForStaff() });
  })
);

router.post(
  '/scan',
  requireStaff,
  body('codigo').isString().trim().isLength({ min: 1, max: 200 }).withMessage('Escribe o escanea el código de la compra'),
  validation,
  asyncHandler(async (req, res) => {
    res.json({ data: await service.scan(req.body.codigo) });
  })
);

router.patch(
  '/:ordenId',
  requireStaff,
  body('estado').isIn(['preparando', 'listo', 'entregado']).withMessage('El estado no es válido'),
  validation,
  asyncHandler(async (req, res) => {
    res.json({ data: await service.advance(req.params.ordenId, req.body.estado, req.user) });
  })
);

module.exports = router;
