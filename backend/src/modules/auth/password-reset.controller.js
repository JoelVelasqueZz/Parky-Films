const resets = require('./password-reset.service');
const validation = require('./auth.validation');
const { badRequest } = require('../../shared/errors');

const invalidLink = () => badRequest('Token inválido o expirado', 'INVALID_RESET_TOKEN');

// Se responde siempre igual y antes de buscar la cuenta, para no revelar qué correos están registrados
const requestPasswordReset = (req, res) => {
  validation.assertResetRequest(req.body);
  res.json({ data: null });

  resets
    .sendLink(req.body.email, req.ip, req.get('User-Agent'))
    .catch((error) => console.error('No se pudo enviar el correo de recuperación:', error.code || error.name));
};

const validateResetToken = async (req, res) => {
  const account = await resets.validateToken(req.params.token);
  if (!account) throw invalidLink();
  res.json({ data: account });
};

const resetPassword = async (req, res) => {
  validation.assertPasswordReset(req.body);
  if (!(await resets.consumeToken(req.body.token, req.body.newPassword, req.ip))) throw invalidLink();
  res.json({ data: null });
};

module.exports = { requestPasswordReset, validateResetToken, resetPassword };
