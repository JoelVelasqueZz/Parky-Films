const { query } = require('express-validator');
const { campo, esDecimal } = require('../../shared/middleware/validators');

const listRules = [
  query('page').optional().isInt({ min: 1 }).withMessage('Página debe ser un número mayor a 0'),
  query('limit').optional().isInt({ min: 1, max: 100 }).withMessage('Límite debe estar entre 1 y 100'),
  query('tipo').optional().isIn(['entradas', 'bar']).withMessage('El tipo debe ser entradas o bar'),
  query('estado').optional().isIn(['completada', 'pendiente', 'cancelada', 'reembolsada']).withMessage('Ese estado no existe')
];

const cancelRules = [campo('reembolsoEsperado', (v) => esDecimal(v, 0, 1000000), 'El reembolso no es válido', { opcional: true })];

module.exports = { listRules, cancelRules };
