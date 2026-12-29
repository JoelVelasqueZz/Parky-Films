const express = require('express');
const { body } = require('express-validator');
const service = require('./tickets.service');
const { authenticateToken, requireStaff } = require('../auth/auth.middleware');
const validation = require('../../shared/middleware/validation');
const { asyncHandler } = require('../../shared/middleware/error-handler');

const router = express.Router();
router.use(authenticateToken, requireStaff);

router.get(
  '/today',
  asyncHandler(async (req, res) => {
    res.json({ data: await service.findToday() });
  })
);

router.post(
  '/validate',
  body('codigo').isString().isLength({ min: 1, max: 200 }).withMessage('Escribe o escanea el código de la entrada'),
  validation,
  asyncHandler(async (req, res) => {
    res.json({ data: await service.validate(req.body.codigo, req.user) });
  })
);

module.exports = router;
