const { ApiError } = require('../errors');

// Envuelve un controlador asíncrono para que sus errores lleguen a errorHandler
const asyncHandler = (handler) => (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);

// El único lugar donde se escribe la respuesta de un fallo
const sendError = (res, { status, code, message, fields }) =>
  res.status(status).json({ code, error: message, ...(fields && { fields }) });

// eslint-disable-next-line no-unused-vars -- Express reconoce el manejador de errores por sus cuatro parámetros
const errorHandler = (error, req, res, next) => {
  if (error instanceof ApiError) return sendError(res, error);
  // Petición mal formada (por ejemplo, un JSON incompleto). No se registra: el error incluye el cuerpo recibido
  if (error.status >= 400 && error.status < 500) {
    return sendError(res, { status: error.status, code: 'BAD_REQUEST', message: 'La petición no es válida' });
  }
  console.error('Error global:', error);
  sendError(res, { status: 500, code: 'INTERNAL_ERROR', message: 'Error interno del servidor' });
};

module.exports = { asyncHandler, errorHandler, sendError };
