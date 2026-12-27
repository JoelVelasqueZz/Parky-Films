const jwt = require('jsonwebtoken');

const { getSecret } = require('../../shared/config/secrets');

const EMISOR = { issuer: 'parkyfilms-api', audience: 'parkyfilms-app' };

class JWTUtils {
  /** Token de una sesión. Solo lleva identificadores: el nombre, el correo y el rol se leen de la base */
  static generateToken({ id, sesion }, segundos) {
    return jwt.sign({ id, sesion }, getSecret('JWT_SECRET'), { ...EMISOR, expiresIn: segundos });
  }

  static verifyToken(token) {
    return jwt.verify(token, getSecret('JWT_SECRET'), { ...EMISOR, algorithms: ['HS256'] });
  }
}

module.exports = JWTUtils;
