const sessions = require('./sessions.service');
const jwt = require('./jwt');
const { unauthorized, forbidden } = require('../../shared/errors');

const SESION_TERMINADA = 'Tu sesión terminó. Vuelve a iniciar sesión.';

/** Devuelve el usuario y la sesión del token, o lanza el motivo por el que no sirve */
const readSession = async (req) => {
  const token = req.headers['authorization']?.split(' ')[1]; // Bearer TOKEN
  if (!token) throw unauthorized('Token de acceso requerido', 'NO_TOKEN');

  let claims;
  try {
    claims = jwt.verifyToken(token);
  } catch {
    throw unauthorized(SESION_TERMINADA, 'INVALID_TOKEN');
  }
  // Los tokens emitidos antes de que existieran las sesiones ya no sirven
  if (!claims.sesion) throw unauthorized(SESION_TERMINADA, 'INVALID_TOKEN');

  const user = await sessions.findUser(claims.sesion, claims.id);
  if (!user) throw unauthorized(SESION_TERMINADA, 'SESSION_CLOSED');
  return { user, sesionId: claims.sesion };
};

/**
 * Exige un token de una sesión vigente. El rol y el estado de la cuenta se leen de la base en cada petición,
 * así un cambio de rol o una desactivación valen de inmediato
 */
const authenticateToken = async (req, res, next) => {
  try {
    const { user, sesionId } = await readSession(req);
    req.user = user;
    req.sesionId = sesionId;
    next();
  } catch (error) {
    next(error);
  }
};

/** Para rutas públicas que muestran algo propio de quien inició sesión. Sin una sesión vigente, atiende como a un visitante */
const identifyUser = async (req, res, next) => {
  try {
    req.user = (await readSession(req)).user;
    next();
  } catch (error) {
    next(error.status === 401 ? undefined : error);
  }
};

const requireAdmin = (req, res, next) =>
  req.user?.role === 'admin'
    ? next()
    : next(forbidden('Acceso denegado. Se requieren permisos de administrador', 'INSUFFICIENT_PERMISSIONS'));

/** Personal del cine: valida entradas y atiende el bar */
const esPersonal = (user) => ['admin', 'empleado'].includes(user?.role);

const requireStaff = (req, res, next) =>
  esPersonal(req.user)
    ? next()
    : next(forbidden('Acceso denegado. Esta sección es del personal del cine', 'INSUFFICIENT_PERMISSIONS'));

const requireAdminOrSelf = (req, res, next) =>
  req.user.role === 'admin' || req.user.id === parseInt(req.params.id)
    ? next()
    : next(forbidden('Solo puedes acceder a tu propia información o ser administrador'));

module.exports = { authenticateToken, identifyUser, requireAdmin, requireStaff, requireAdminOrSelf, esPersonal };
