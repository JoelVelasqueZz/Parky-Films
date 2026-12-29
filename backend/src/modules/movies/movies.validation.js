const { campo, esEntero, esDecimal, esTexto, esFechaHora } = require('../../shared/middleware/validators');
const validation = require('../../shared/middleware/validation');
const { IDS_CLASIFICACION } = require('../showtimes/catalog');

const validarPelicula = [
  campo('titulo', (v) => esTexto(v, 255), 'El título es obligatorio (máximo 255 caracteres)'),
  campo('sinopsis', (v) => esTexto(v, 5000), 'La sinopsis es obligatoria (máximo 5000 caracteres)'),
  campo('director', (v) => esTexto(v, 255), 'El director es obligatorio (máximo 255 caracteres)'),
  campo('genero', (v) => esTexto(v, 100), 'El género es obligatorio (máximo 100 caracteres)'),
  campo('anio', (v) => esEntero(v, 1888, 2100), 'El año debe estar entre 1888 y 2100'),
  campo('fechaEstreno', esFechaHora, 'La fecha de estreno no es válida'),
  campo('rating', (v) => esDecimal(v, 0, 10), 'El rating debe estar entre 0 y 10', { opcional: true }),
  campo('poster', (v) => esTexto(v, 500, 0), 'El póster no puede exceder 500 caracteres', { opcional: true }),
  campo('estudio', (v) => esTexto(v, 500, 0), 'El estudio no puede exceder 500 caracteres', { opcional: true }),
  campo('duracion', (v) => esTexto(v, 50, 0), 'La duración no puede exceder 50 caracteres', { opcional: true }),
  campo('trailer', (v) => esTexto(v, 255, 0), 'El tráiler no puede exceder 255 caracteres', { opcional: true }),
  campo('duracionMinutos', (v) => esEntero(v, 1, 600), 'La duración en minutos debe estar entre 1 y 600', { opcional: true }),
  campo('clasificacion', (v) => IDS_CLASIFICACION.includes(v), 'La clasificación no existe', { opcional: true }),
  validation
];

module.exports = { validarPelicula };
