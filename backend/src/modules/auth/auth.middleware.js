const sessions = require('./sessions.service');
const jwt = require('./jwt');
const { unauthorized, forbidden } = require('../../shared/errors');

const SESION_TERMINADA = 'Tu sesión terminó. Vuelve a iniciar sesión.';

/**
 * Exige un token de una sesión vigente. El rol y el estado de la cuenta se leen de la base en cada petición,
 * así un cambio de rol o una desactivación valen de inmediato
 */
const authenticateToken = async (req, res, next) => {
  const token = req.headers['authorization']?.split(' ')[1]; // Bearer TOKEN
  if (!token) return next(unauthorized('Token de acceso requerido', 'NO_TOKEN'));

  let claims;
  try {
    claims = jwt.verifyToken(token);
  } catch {
    return next(unauthorized(SESION_TERMINADA, 'INVALID_TOKEN'));
  }
  // Los tokens emitidos antes de que existieran las sesiones ya no sirven
  if (!claims.sesion) return next(unauthorized(SESION_TERMINADA, 'INVALID_TOKEN'));

  try {
    const user = await sessions.findUser(claims.sesion, claims.id);
    if (!user) return next(unauthorized(SESION_TERMINADA, 'SESSION_CLOSED'));
    req.user = user;
    req.sesionId = claims.sesion;
    next();
  } catch (error) {
    next(error);
  }
};

const requireAdmin = (req, res, next) =>
  req.user?.role === 'admin'
    ? next()
    : next(forbidden('Acceso denegado. Se requieren permisos de administrador', 'INSUFFICIENT_PERMISSIONS'));

const requireAdminOrSelf = (req, res, next) =>
  req.user.role === 'admin' || req.user.id === parseInt(req.params.id)
    ? next()
    : next(forbidden('Solo puedes acceder a tu propia información o ser administrador'));

module.exports = { authenticateToken, requireAdmin, requireAdminOrSelf };
