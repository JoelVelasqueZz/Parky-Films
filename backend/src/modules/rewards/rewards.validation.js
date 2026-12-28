const { body, param, query } = require('express-validator');
const { campo, esEntero, esTexto, MAX_ENTERO } = require('../../shared/middleware/validators');

const CATEGORIES = ['peliculas', 'bar', 'especial', 'descuentos'];
const TYPES = ['descuento', 'producto', 'paquete', 'experiencia', 'codigo', 'bonus'];
const IMAGE_PREFIXES = ['http://', 'https://', 'assets/', 'data:'];

const isImageUrl = (value) => esTexto(value, 500) && IMAGE_PREFIXES.some((prefix) => value.startsWith(prefix));
const isAmount = (value) => ['number', 'string'].includes(typeof value) && !isNaN(Number(value)) &&
  Number(value) >= 0 && Number(value) <= 99999999;

const optionalFields = [
  campo('disponible', (v) => typeof v === 'boolean', 'Disponible debe ser verdadero o falso', { opcional: true }),
  campo('terminos', (v) => Array.isArray(v) && v.length <= 50 && v.every((t) => esTexto(t, 500)), 'Los términos deben ser una lista de textos', { opcional: true })
];

const imageRule = body('imagenUrl').optional({ checkFalsy: true }).custom(isImageUrl)
  .withMessage('URL de imagen debe ser válida (http/https/assets/data)');

const createRules = [
  ...optionalFields,
  body('nombre').isLength({ min: 3, max: 255 }).withMessage('Nombre debe tener entre 3 y 255 caracteres'),
  body('descripcion').isLength({ min: 10, max: 1000 }).withMessage('Descripción debe tener entre 10 y 1000 caracteres'),
  body('categoria').isIn(CATEGORIES).withMessage('Categoría inválida'),
  campo('puntosRequeridos', (v) => esEntero(v), 'Puntos requeridos debe ser un número positivo'),
  body('tipo').isIn(TYPES).withMessage('Tipo inválido'),
  body('stock').optional({ checkFalsy: true }).isInt({ min: 0, max: MAX_ENTERO }).withMessage('Stock debe ser un número no negativo'),
  body('valor').optional({ checkFalsy: true }).isFloat({ min: 0, max: 99999999 }).withMessage('Valor debe ser un número positivo o cero'),
  body('limitePorUsuario').optional().isInt({ min: 1, max: MAX_ENTERO }).withMessage('Límite por usuario debe ser positivo'),
  body('validezDias').optional().isInt({ min: 1, max: 3650 }).withMessage('Validez en días debe ser positiva'),
  imageRule
];

const updateRules = [
  ...optionalFields,
  campo('limitePorUsuario', (v) => esEntero(v), 'Límite por usuario debe ser positivo', { opcional: true }),
  campo('validezDias', (v) => esEntero(v, 1, 3650), 'Validez en días debe ser positiva', { opcional: true }),
  body('nombre').optional().isLength({ min: 3, max: 255 }).withMessage('Nombre debe tener entre 3 y 255 caracteres'),
  body('descripcion').optional().isLength({ min: 10, max: 1000 }).withMessage('Descripción debe tener entre 10 y 1000 caracteres'),
  body('categoria').optional().isIn(CATEGORIES).withMessage('Categoría inválida'),
  campo('puntosRequeridos', (v) => v === undefined || esEntero(v), 'Puntos requeridos debe ser un número positivo'),
  body('tipo').optional().isIn(TYPES).withMessage('Tipo inválido'),
  body('stock').optional({ checkFalsy: true }).custom(isAmount).withMessage('Stock debe ser un número no negativo'),
  body('valor').optional({ checkFalsy: true }).custom(isAmount).withMessage('Valor debe ser un número positivo o cero'),
  imageRule
];

const redemptionListRules = [
  query('incluirUsados').optional().isBoolean().withMessage('incluirUsados debe ser boolean')
];

const codeRules = [
  param('codigo').isLength({ min: 6, max: 50 }).withMessage('Código de canje inválido')
];

module.exports = { createRules, updateRules, redemptionListRules, codeRules };
