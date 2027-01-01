const express = require('express');
const router = express.Router();
const promotions = require('./promotions.service');
const { authenticateToken, requireAdmin } = require('../auth/auth.middleware');
const { asyncHandler } = require('../../shared/middleware/error-handler');
const { campo, esEntero } = require('../../shared/middleware/validators');
const validation = require('../../shared/middleware/validation');

const updateRules = [
  campo('activa', (v) => typeof v === 'boolean', 'Indica si está activa', { opcional: true }),
  campo('productoId', (v) => esEntero(v), 'El producto no es válido', { opcional: true }),
  validation
];

router.get('/', asyncHandler(async (req, res) => res.json({ data: await promotions.listCurrent() })));

router.get(
  '/admin',
  authenticateToken,
  requireAdmin,
  asyncHandler(async (req, res) => res.json({ data: await promotions.list() }))
);

router.put(
  '/:clave',
  authenticateToken,
  requireAdmin,
  updateRules,
  asyncHandler(async (req, res) => {
    const { activa, productoId } = req.body;
    const changes = { activa, productoId: productoId == null ? undefined : Number(productoId) };
    res.json({ data: await promotions.update(req.params.clave, changes) });
  })
);

module.exports = router;
