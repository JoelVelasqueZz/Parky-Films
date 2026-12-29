// Las fechas sin hora se comparan con el día de Ecuador, esté donde esté el servidor
process.env.TZ = 'America/Guayaquil';

const path = require('path');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const session = require('express-session');

const { getSecret } = require('./shared/config/secrets');
const routes = require('./routes');
const { forbidden, notFound } = require('./shared/errors');
const { errorHandler } = require('./shared/middleware/error-handler');
const { validarConsulta } = require('./shared/middleware/validators');

// Crea la app sin abrir un puerto ni conectarse: server.js la arranca y las pruebas la usan directamente
function createApp() {
  const app = express();

  // ==================== MIDDLEWARES ====================

  app.use(helmet());

  // Imágenes del catálogo. La base guarda rutas como assets/movies/x.jpg
  app.use('/assets', express.static(path.join(__dirname, '..', 'public', 'assets')));

  const allowedOrigins = [
    'http://localhost:4200',
    'http://127.0.0.1:4200',
    process.env.FRONTEND_URL
  ].filter(Boolean);

  app.use(cors({
    origin: (origin, callback) => {
      // Sin origen: peticiones que no vienen de una página (Postman, curl, redirecciones)
      if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
      callback(forbidden('CORS: Origin no permitido', 'CORS_NOT_ALLOWED'));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
    allowedHeaders: ['Origin', 'X-Requested-With', 'Content-Type', 'Accept', 'Authorization', 'Cache-Control'],
    exposedHeaders: ['Authorization'],
    maxAge: 86400
  }));

  // Cookie de paso para entrar con Google: guarda el state y entrega la sesión al volver. El resto de la API usa el token
  app.use('/api/auth', session({
    name: 'parkyfilms.google',
    secret: getSecret('SESSION_SECRET'),
    resave: false,
    saveUninitialized: false,
    cookie: { path: '/api/auth', httpOnly: true, sameSite: 'lax', secure: 'auto', maxAge: 10 * 60 * 1000 }
  }));

  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true }));

  // ==================== RUTAS ====================

  app.use('/api', validarConsulta, routes);

  app.use('*', (req, res, next) => next(notFound('Endpoint no encontrado')));
  app.use(errorHandler);

  return app;
}

module.exports = { createApp };
