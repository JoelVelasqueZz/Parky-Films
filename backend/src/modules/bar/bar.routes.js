const express = require('express');
const router = express.Router();
require('../../shared/middleware/validators').validarParametros(router);
const { authenticateToken, requireAdmin } = require('../auth/auth.middleware');
const { validarProducto } = require('./bar.validation');
const controller = require('./bar.controller');

router.get('/', controller.getAllProducts);
router.get('/categories', controller.getCategories);
router.get('/:id', controller.getProductById);
router.post('/', authenticateToken, requireAdmin, validarProducto, controller.createProduct);
router.put('/:id', authenticateToken, requireAdmin, validarProducto, controller.updateProduct);
router.patch('/:id/toggle-disponibilidad', authenticateToken, requireAdmin, controller.toggleAvailability);
router.delete('/:id', authenticateToken, requireAdmin, controller.deleteProduct);

module.exports = router;
