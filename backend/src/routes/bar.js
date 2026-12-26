const express = require('express');
const router = express.Router();
require('../middleware/validadores').validarParametros(router);
const BarController = require('../controllers/bar/barController');
const validation = require('../middleware/validation');
const { authenticateToken, requireAdmin } = require('../middleware/auth');
const { campo, esDecimal, esTexto } = require('../middleware/validadores');

const precio = (nombre, mensaje) => campo(nombre, (v) => esDecimal(v), mensaje);
const lista = (nombre, mensaje) => campo(nombre, (v) => Array.isArray(v) && v.length <= 50, mensaje, { opcional: true });
const interruptor = (nombre, mensaje) => campo(nombre, (v) => typeof v === 'boolean', mensaje, { opcional: true });

// Los largos son los de cada columna
const validarProducto = [
  campo('nombre', (v) => esTexto(v, 255), 'El nombre es obligatorio (máximo 255 caracteres)'),
  campo('descripcion', (v) => esTexto(v, 1000), 'La descripción es obligatoria (máximo 1000 caracteres)'),
  campo('categoria', (v) => esTexto(v, 100), 'La categoría es obligatoria (máximo 100 caracteres)'),
  precio('precio', 'El precio debe ser mayor a 0'),
  campo('descuento', (v) => esDecimal(v, 0), 'El descuento no puede ser negativo', { opcional: true }),
  campo('imagen', (v) => esTexto(v, 500, 0), 'La imagen no puede exceder 500 caracteres', { opcional: true }),
  interruptor('disponible', 'Disponible debe ser verdadero o falso'),
  interruptor('es_combo', 'Es combo debe ser verdadero o falso'),
  lista('tamanos', 'Los tamaños deben ser una lista'),
  campo('tamanos.*.nombre', (v) => esTexto(v, 100), 'Cada tamaño necesita un nombre (máximo 100 caracteres)'),
  precio('tamanos.*.precio', 'El precio de cada tamaño debe ser mayor a 0'),
  lista('extras', 'Los extras deben ser una lista'),
  campo('extras.*.nombre', (v) => esTexto(v, 100), 'Cada extra necesita un nombre (máximo 100 caracteres)'),
  precio('extras.*.precio', 'El precio de cada extra debe ser mayor a 0'),
  lista('combo_items', 'Los productos del combo deben ser una lista'),
  campo('combo_items.*.item_nombre', (v) => esTexto(v, 255), 'Cada producto del combo necesita un nombre (máximo 255 caracteres)'),
  validation
];

// ============================================
// RUTAS PÚBLICAS (sin autenticación)
// ============================================

router.get('/', BarController.getAllProducts);
router.get('/search', BarController.searchProducts);
router.get('/categories', BarController.getCategories);
router.get('/combos', BarController.getCombos);
router.get('/category/:categoria', BarController.getProductsByCategory);
router.get('/:id', BarController.getProductById);

// ============================================
// RUTAS PROTEGIDAS (requieren autenticación de admin)
// ============================================

// Crear producto
router.post('/', 
  authenticateToken, 
  requireAdmin, 
  validarProducto,
  BarController.createProduct
);

// Actualizar producto
router.put('/:id', 
  authenticateToken, 
  requireAdmin, 
  validarProducto,
  BarController.updateProduct
);

// Cambiar disponibilidad (activar/desactivar)
router.patch('/:id/toggle-disponibilidad', 
  authenticateToken, 
  requireAdmin, 
  BarController.toggleDisponibilidad
);

// ✅ SIMPLIFICADO: Solo eliminar (soft delete directo)
router.delete('/:id', 
  authenticateToken, 
  requireAdmin, 
  BarController.deleteProduct
);

module.exports = router;