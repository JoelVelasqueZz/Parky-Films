// middleware/validation.js
const { validationResult } = require('express-validator');

/**
 * Responde 400 si express-validator encontró errores.
 * No devuelve el valor recibido: podría ser una contraseña.
 */
const validation = (req, res, next) => {
  const errors = validationResult(req);
  
  if (!errors.isEmpty()) {
    const errorMessages = errors.array().map(error => ({
      field: error.path || error.param,
      message: error.msg
    }));
    
    return res.status(400).json({
      success: false,
      message: 'Datos de entrada inválidos',
      errors: errorMessages
    });
  }
  
  next();
};

module.exports = validation;