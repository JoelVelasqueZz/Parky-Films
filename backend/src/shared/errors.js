/** Fallo que se responde tal cual: { code, error } y, si falla la validación, { fields } */
class ApiError extends Error {
  constructor(status, code, message, fields) {
    super(message);
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

const badRequest = (message, code = 'INVALID_DATA', fields) => new ApiError(400, code, message, fields);
const unauthorized = (message, code = 'NO_TOKEN') => new ApiError(401, code, message);
const forbidden = (message, code = 'FORBIDDEN') => new ApiError(403, code, message);
const notFound = (message, code = 'NOT_FOUND') => new ApiError(404, code, message);
const conflict = (message, code = 'CONFLICT') => new ApiError(409, code, message);

/** Para `.catch()`: un valor único repetido en la base se responde como conflicto */
const onDuplicate = (message) => (error) => {
  throw error.code === '23505' ? conflict(message) : error;
};

module.exports = { ApiError, badRequest, unauthorized, forbidden, notFound, conflict, onDuplicate };
