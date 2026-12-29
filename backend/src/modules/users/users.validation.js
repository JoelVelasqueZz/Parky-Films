const { campo, esCorreo, esTexto } = require('../../shared/middleware/validators');
const validation = require('../../shared/middleware/validation');

const optional = { opcional: true };

const userRules = [
  campo('nombre', (v) => esTexto(v, 255), 'Escribe un nombre de hasta 255 caracteres', optional),
  campo('email', esCorreo, 'Escribe un correo válido', optional),
  campo('avatar', (v) => esTexto(v, 500, 0), 'El avatar no es válido', optional),
  campo('role', (v) => ['admin', 'empleado', 'cliente'].includes(v), 'El rol debe ser admin, empleado o cliente', optional),
  validation
];

const statusRules = [campo('activo', (v) => typeof v === 'boolean', 'Indica si la cuenta queda activa'), validation];

module.exports = { userRules, statusRules };
