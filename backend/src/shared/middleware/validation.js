const { validationResult } = require('express-validator');
const { badRequest } = require('../errors');

/** Responde 400 si express-validator encontró errores. No devuelve el valor recibido: podría ser una contraseña */
const validation = (req, res, next) => {
  const result = validationResult(req);
  if (result.isEmpty()) return next();
  const fields = result.array().map((error) => ({ field: error.path ?? error.param, message: error.msg }));
  next(badRequest('Datos de entrada inválidos', 'INVALID_DATA', fields));
};

module.exports = validation;
