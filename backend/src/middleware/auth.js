const JWTUtils = require('../utils/jwt');
const Sesion = require('../models/Sesion');

const sinSesion = (res, code, error) => res.status(401).json({ success: false, error, code });

// Middleware para verificar autenticación: el token debe ser válido y su sesión seguir abierta
const authenticateToken = async (req, res, next) => {
  const token = req.headers['authorization']?.split(' ')[1]; // Bearer TOKEN
  if (!token) return sinSesion(res, 'NO_TOKEN', 'Token de acceso requerido');

  let datos;
  try {
    datos = JWTUtils.verifyToken(token);
  } catch {
    return sinSesion(res, 'INVALID_TOKEN', 'Tu sesión terminó. Vuelve a iniciar sesión.');
  }
  // Los tokens anteriores a la tabla de sesiones no la llevan
  if (!datos.sesion) return sinSesion(res, 'INVALID_TOKEN', 'Tu sesión terminó. Vuelve a iniciar sesión.');

  try {
    const usuario = await Sesion.usuario(datos.sesion, datos.id);
    if (!usuario) return sinSesion(res, 'SESSION_CLOSED', 'Tu sesión terminó. Vuelve a iniciar sesión.');

    req.user = usuario;
    req.sesionId = datos.sesion;
    next();
  } catch (error) {
    // Un fallo de la base no significa que la sesión sea inválida
    console.error('Error en autenticación:', error);
    res.status(500).json({ success: false, error: 'Error interno del servidor' });
  }
};

// Middleware para verificar roles específicos
const requireRole = (roles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        error: 'Autenticación requerida',
        code: 'AUTH_REQUIRED'
      });
    }

    // roles puede ser string o array
    const allowedRoles = Array.isArray(roles) ? roles : [roles];
    
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        error: 'Permisos insuficientes',
        code: 'INSUFFICIENT_PERMISSIONS',
        requiredRoles: allowedRoles,
        userRole: req.user.role
      });
    }

    next();
  };
};

// Middleware específico para admin
const requireAdmin = requireRole('admin');

// Middleware para admin o el propio usuario
const requireAdminOrSelf = (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({
      success: false,
      error: 'Autenticación requerida'
    });
  }

  const targetUserId = parseInt(req.params.id);
  const isAdmin = req.user.role === 'admin';
  const isSelf = req.user.id === targetUserId;

  if (!isAdmin && !isSelf) {
    return res.status(403).json({
      success: false,
      error: 'Solo puedes acceder a tu propia información o ser administrador'
    });
  }

  next();
};

module.exports = {
  authenticateToken,
  requireRole,
  requireAdmin,
  requireAdminOrSelf
};