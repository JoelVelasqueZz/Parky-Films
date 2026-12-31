const { body } = require('express-validator');
const { DOCUMENT_TYPES, isDocument } = require('./documents');
const { CARD_BRANDS } = require('./account.service');
const { VERSION } = require('../legal/legal.texts');
const { campo, esEntero, esFecha, esTexto, FORMATOS } = require('../../shared/middleware/validators');
const validation = require('../../shared/middleware/validation');

const isEmpty = (value) => value === null || value === '';

/** Un texto que puede faltar o llegar vacío */
const optional = (name, test, message) => campo(name, (v) => isEmpty(v) || test(v), message, { opcional: true });

const profileRules = [
  optional('apellido', (v) => esTexto(v, 100), 'El apellido no puede pasar de 100 caracteres'),
  optional('telefono', (v) => esTexto(v, 20) && /^\+?[\d\s()-]{7,20}$/.test(v), 'El teléfono no es válido'),
  optional('documentoTipo', (v) => DOCUMENT_TYPES.includes(v), 'El tipo de documento no es válido'),
  optional('documento', (v) => esTexto(v, 20), 'El documento no es válido'),
  optional('fechaNacimiento', (v) => esFecha(v) && v >= '1900-01-01' && v <= new Date().toISOString().slice(0, 10), 'La fecha de nacimiento no es válida'),
  validation
];

const preferenceRules = [
  campo('promociones', (v) => typeof v === 'boolean', 'Indica sí o no', { opcional: true }),
  campo('recomendaciones', (v) => typeof v === 'boolean', 'Indica sí o no', { opcional: true }),
  // Un género puede salir de la cartelera y volver: solo se comprueba que sea un texto
  campo('generos', (v) => v === undefined || (Array.isArray(v) && v.length <= 20 && v.every((g) => esTexto(g, 100))), 'Los géneros no son válidos'),
  optional('formato', (v) => FORMATOS.includes(v), 'El formato no existe'),
  validation
];

const CARD_FIELDS = ['marca', 'ultimos4', 'mes', 'anio'];

const cardRules = [
  // Un número completo o un CVV se rechazan en vez de ignorarse: no deben ni salir del formulario
  body().custom((value) => {
    if (Object.keys(value ?? {}).some((key) => !CARD_FIELDS.includes(key))) {
      throw new Error('Solo se guarda la marca, los 4 últimos dígitos y el vencimiento');
    }
    return true;
  }),
  campo('marca', (v) => CARD_BRANDS.includes(v), 'Elige la marca de la tarjeta'),
  campo('ultimos4', (v) => typeof v === 'string' && /^\d{4}$/.test(v), 'Escribe solo los 4 últimos dígitos'),
  campo('mes', (v) => esEntero(v, 1, 12), 'El mes no es válido'),
  campo('anio', (v) => esEntero(v, 2000, 2100), 'El año no es válido'),
  validation
];

/** Los datos de una factura, en el perfil o al pagar. `prefix`: dónde llegan en el cuerpo */
const billingFields = (prefix = '') => {
  const given = (value, { req }) => {
    const billing = prefix ? req.body.facturacion : req.body;
    if (!isDocument(billing?.documentoTipo, value)) throw new Error('Ese número de documento no es válido');
    return true;
  };
  return [
    campo(`${prefix}documentoTipo`, (v) => DOCUMENT_TYPES.includes(v), 'El tipo de documento no es válido'),
    body(`${prefix}documento`).custom(given),
    campo(`${prefix}nombre`, (v) => esTexto(v, 200, 2), 'Escribe el nombre o la razón social'),
    optional(`${prefix}direccion`, (v) => esTexto(v, 255), 'La dirección no puede pasar de 255 caracteres')
  ];
};

/** Guardar en el perfil: sin documento se borran */
const billingRules = [
  async (req, res, next) => {
    if (!req.body?.documento && !req.body?.documentoTipo) return next();
    for (const rule of billingFields()) await rule.run(req);
    next();
  },
  validation
];

const acceptanceRules = [
  campo('version', (v) => v === VERSION, 'Los términos cambiaron: vuelve a cargar la página'),
  campo('aceptaTerminos', (v) => v === true, 'Debes aceptar los términos y la política de privacidad'),
  campo('mayorDe15', (v) => v === true, 'Debes declarar que tienes 15 años o más'),
  validation
];

module.exports = { profileRules, preferenceRules, cardRules, billingFields, billingRules, acceptanceRules };
