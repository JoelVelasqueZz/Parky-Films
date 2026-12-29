const { campo, esDecimal, esEntero, esTexto } = require('../../shared/middleware/validators');
const validation = require('../../shared/middleware/validation');

const precio = (nombre, mensaje) => campo(nombre, (v) => esDecimal(v), mensaje);
const lista = (nombre, mensaje) => campo(nombre, (v) => Array.isArray(v) && v.length <= 50, mensaje, { opcional: true });
const interruptor = (nombre, mensaje) => campo(nombre, (v) => typeof v === 'boolean', mensaje, { opcional: true });

const validarProducto = [
  campo('nombre', (v) => esTexto(v, 255), 'El nombre es obligatorio (máximo 255 caracteres)'),
  campo('descripcion', (v) => esTexto(v, 1000), 'La descripción es obligatoria (máximo 1000 caracteres)'),
  campo('categoria', (v) => esTexto(v, 100), 'La categoría es obligatoria (máximo 100 caracteres)'),
  precio('precio', 'El precio debe ser mayor a 0'),
  campo('descuento', (v) => esDecimal(v, 0), 'El descuento no puede ser negativo', { opcional: true }),
  campo('imagen', (v) => esTexto(v, 500, 0), 'La imagen no puede exceder 500 caracteres', { opcional: true }),
  campo('existencias', (v) => esEntero(v, 0, 100000), 'Las existencias son un número entero, o vacío si no hay límite', { opcional: true }),
  interruptor('disponible', 'Disponible debe ser verdadero o falso'),
  interruptor('esCombo', 'Es combo debe ser verdadero o falso'),
  lista('tamanos', 'Los tamaños deben ser una lista'),
  campo('tamanos.*.nombre', (v) => esTexto(v, 100), 'Cada tamaño necesita un nombre (máximo 100 caracteres)'),
  precio('tamanos.*.precio', 'El precio de cada tamaño debe ser mayor a 0'),
  lista('extras', 'Los extras deben ser una lista'),
  campo('extras.*.nombre', (v) => esTexto(v, 100), 'Cada extra necesita un nombre (máximo 100 caracteres)'),
  precio('extras.*.precio', 'El precio de cada extra debe ser mayor a 0'),
  lista('comboItems', 'Los productos del combo deben ser una lista'),
  campo('comboItems.*.itemNombre', (v) => esTexto(v, 255), 'Cada producto del combo necesita un nombre (máximo 255 caracteres)'),
  validation
];

module.exports = { validarProducto };
