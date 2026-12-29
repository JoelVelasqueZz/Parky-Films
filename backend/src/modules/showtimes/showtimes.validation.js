const { campo, esEntero, esDecimal, esFecha, esHora, SALAS, FORMATOS } = require('../../shared/middleware/validators');
const validation = require('../../shared/middleware/validation');
const { IDS_IDIOMA } = require('./catalog');

const validarNuevaFuncion = [
  campo('peliculaId', (v) => esEntero(v), 'La película no es válida'),
  campo('fecha', esFecha, 'La fecha no es válida'),
  campo('hora', esHora, 'La hora no es válida'),
  campo('sala', (v) => SALAS.includes(v), 'La sala no existe'),
  campo('precio', (v) => esDecimal(v), 'El precio debe ser mayor a 0'),
  campo('formato', (v) => v === undefined || FORMATOS.includes(v), 'El formato no existe'),
  campo('idioma', (v) => v === undefined || IDS_IDIOMA.includes(v), 'El idioma no existe'),
  campo('asientosDisponibles', (v) => v === undefined || esEntero(v, 1, 100), 'Los asientos deben estar entre 1 y 100'),
  validation
];

// En un cambio llega solo lo que se modifica; lo que llega no puede ser nulo
const siLlega = (prueba) => (v) => v === undefined || prueba(v);

const validarCambioDeFuncion = [
  campo('fecha', siLlega(esFecha), 'La fecha no es válida'),
  campo('hora', siLlega(esHora), 'La hora no es válida'),
  campo('sala', siLlega((v) => SALAS.includes(v)), 'La sala no existe'),
  campo('precio', siLlega((v) => esDecimal(v)), 'El precio debe ser mayor a 0'),
  campo('formato', siLlega((v) => FORMATOS.includes(v)), 'El formato no existe'),
  campo('idioma', siLlega((v) => IDS_IDIOMA.includes(v)), 'El idioma no existe'),
  campo('asientosDisponibles', siLlega((v) => esEntero(v, 0, 100)), 'Los asientos deben estar entre 0 y 100'),
  campo('activo', siLlega((v) => typeof v === 'boolean'), 'Activo debe ser verdadero o falso'),
  validation
];

// El motivo lo leerá quien compró
const esMotivo = (v) => typeof v === 'string' && v.trim().length > 0 && v.trim().length <= 255;
const motivo = campo('motivo', esMotivo, 'Explica el motivo en menos de 255 caracteres');

const validarCancelacion = [motivo, validation];

const validarReprogramacion = [
  campo('fecha', esFecha, 'La fecha no es válida'),
  campo('hora', esHora, 'La hora no es válida'),
  campo('sala', siLlega((v) => SALAS.includes(v)), 'La sala no existe'),
  motivo,
  validation
];

module.exports = { validarNuevaFuncion, validarCambioDeFuncion, validarCancelacion, validarReprogramacion };
