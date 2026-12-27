const JWTUtils = require('./jwt');
const Sesion = require('./sessions.repository');
const { unauthorized, forbidden } = require('../../shared/errors');

const sinSesion = (next, code, message) => next(unauthorized(message, code));

// Middleware para verificar autenticación: el token debe ser válido y su sesión seguir abierta
const authenticateToken = async (req, res, next) => {
  const token = req.headers['authorization']?.split(' ')[1]; // Bearer TOKEN
  if (!token) return sinSesion(next, 'NO_TOKEN', 'Token de acceso requerido');

  let datos;
  try {
    datos = JWTUtils.verifyToken(token);
  } catch {
    return sinSesion(next, 'INVALID_TOKEN', 'Tu sesión terminó. Vuelve a iniciar sesión.');
  }
  // Los tokens anteriores a la tabla de sesiones no la llevan
  if (!datos.sesion) return sinSesion(next, 'INVALID_TOKEN', 'Tu sesión terminó. Vuelve a iniciar sesión.');

  try {
    const usuario = await Sesion.usuario(datos.sesion, datos.id);
    if (!usuario) return sinSesion(next, 'SESSION_CLOSED', 'Tu sesión terminó. Vuelve a iniciar sesión.');

    req.user = usuario;
    req.sesionId = datos.sesion;
    next();
  } catch (error) {
    // Un fallo de la base no significa que la sesión sea inválida
    console.error('Error en autenticación:', error);
    next(error);
  }
};

/** Solo administradores */
const requireAdmin = (req, res, next) =>
  req.user?.role === 'admin' ? next() : next(forbidden('Acceso denegado. Se requieren permisos de administrador', 'INSUFFICIENT_PERMISSIONS'));

/** El propio usuario (según :id) o un administrador */
const requireAdminOrSelf = (req, res, next) =>
  req.user.role === 'admin' || req.user.id === parseInt(req.params.id)
    ? next()
    : next(forbidden('Solo puedes acceder a tu propia información o ser administrador'));

module.exports = {
  authenticateToken,
  requireAdmin,
  requireAdminOrSelf
};
