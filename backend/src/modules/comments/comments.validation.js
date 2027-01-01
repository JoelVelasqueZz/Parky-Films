const { body } = require('express-validator');
const { campo, esEntero } = require('../../shared/middleware/validators');

const lengthRule = (field, min, max, message) => body(field).trim().isLength({ min, max }).withMessage(message);

const TITLE = 'El título debe tener entre 3 y 200 caracteres';
const CONTENT = 'El contenido debe tener entre 10 y 2000 caracteres';
const RATING = 'La puntuación debe ser entre 1 y 5';

const createRules = [
  body('tipo').isIn(['pelicula', 'sistema', 'sugerencia']).withMessage('Tipo de comentario inválido'),
  lengthRule('titulo', 3, 200, TITLE),
  lengthRule('contenido', 10, 2000, CONTENT),
  campo('peliculaId', (v) => esEntero(v), 'ID de película inválido', { opcional: true }),
  campo('puntuacion', (v) => esEntero(v, 1, 5), RATING, { opcional: true })
];

const updateRules = [
  body('titulo').optional().trim().isLength({ min: 3, max: 200 }).withMessage(TITLE),
  body('contenido').optional().trim().isLength({ min: 10, max: 2000 }).withMessage(CONTENT),
  campo('puntuacion', (v) => v === '' || v === undefined || esEntero(v, 1, 5), RATING, { opcional: true })
];

const reactionRules = [body('tipo').isIn(['like', 'dislike']).withMessage('Tipo de reacción inválido')];

const replyRules = [lengthRule('contenido', 5, 1000, 'La respuesta debe tener entre 5 y 1000 caracteres')];

const statusRules = [body('estado').isIn(['activo', 'oculto']).withMessage('El estado no es válido')];

module.exports = { createRules, updateRules, reactionRules, replyRules, statusRules };
