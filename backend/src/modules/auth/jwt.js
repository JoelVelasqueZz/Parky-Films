const jwt = require('jsonwebtoken');
const { getSecret } = require('../../shared/config/secrets');

const EMISOR = { issuer: 'parkyfilms-api', audience: 'parkyfilms-app' };

// El token solo identifica una sesión del servidor. El rol y los datos se leen de la base en cada petición
const generateToken = ({ id, sesion }, seconds) =>
  jwt.sign({ id, sesion }, getSecret('JWT_SECRET'), { ...EMISOR, expiresIn: seconds });

const verifyToken = (token) => jwt.verify(token, getSecret('JWT_SECRET'), { ...EMISOR, algorithms: ['HS256'] });

module.exports = { generateToken, verifyToken };
