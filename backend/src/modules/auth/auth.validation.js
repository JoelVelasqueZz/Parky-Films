const { badRequest } = require('../../shared/errors');
const { esCorreo, esTexto } = require('../../shared/middleware/validators');
const { errorDeContrasena } = require('./password');

const invalid = (message, ...fields) =>
  badRequest(
    message,
    'INVALID_DATA',
    fields.map((field) => ({ field, message }))
  );

const requireAll = (data, names) => {
  const missing = names.filter((name) => !data[name]);
  if (missing.length) throw invalid('Todos los campos son obligatorios', ...missing);
};

const requireNewPassword = (password, field) => {
  const reason = errorDeContrasena(password);
  if (reason) throw invalid(reason, field);
};

const requireEmail = (email) => {
  if (!esCorreo(email)) throw invalid('Formato de email inválido', 'email');
};

// Las comprobaciones siguen este orden para que se muestre primero el motivo más útil
const assertRegistration = ({ nombre, email, password, confirmarPassword, aceptaTerminos, mayorDe15 }) => {
  requireAll({ nombre, email, password, confirmarPassword }, ['nombre', 'email', 'password', 'confirmarPassword']);
  if (password !== confirmarPassword) throw invalid('Las contraseñas no coinciden', 'confirmarPassword');
  requireNewPassword(password, 'password');
  if (!esTexto(nombre, 255)) throw invalid('Escribe un nombre de hasta 255 caracteres', 'nombre');
  requireEmail(email);
  if (aceptaTerminos !== true) throw invalid('Debes aceptar los términos y la política de privacidad', 'aceptaTerminos');
  if (mayorDe15 !== true) throw invalid('Debes declarar que tienes 15 años o más', 'mayorDe15');
};

const assertCredentials = ({ email, password }) => {
  if (!email || !password) {
    const missing = [!email && 'email', !password && 'password'].filter(Boolean);
    throw invalid('Email y contraseña son obligatorios', ...missing);
  }
};

const assertPasswordChange = ({ currentPassword, newPassword, confirmNewPassword }) => {
  requireAll({ currentPassword, newPassword, confirmNewPassword }, [
    'currentPassword',
    'newPassword',
    'confirmNewPassword'
  ]);
  if (newPassword !== confirmNewPassword) throw invalid('Las nuevas contraseñas no coinciden', 'confirmNewPassword');
  requireNewPassword(newPassword, 'newPassword');
};

const assertResetRequest = ({ email }) => {
  if (!email) throw invalid('El email es obligatorio', 'email');
  requireEmail(email);
};

const assertPasswordReset = ({ token, newPassword, confirmPassword }) => {
  requireAll({ token: typeof token === 'string' && token, newPassword, confirmPassword }, [
    'token',
    'newPassword',
    'confirmPassword'
  ]);
  if (newPassword !== confirmPassword) throw invalid('Las contraseñas no coinciden', 'confirmPassword');
  requireNewPassword(newPassword, 'newPassword');
};

module.exports = {
  assertRegistration,
  assertCredentials,
  assertPasswordChange,
  assertResetRequest,
  assertPasswordReset
};
