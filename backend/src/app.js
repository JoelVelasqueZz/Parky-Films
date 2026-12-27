const path = require('path');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const session = require('express-session');

const { getSecret } = require('./config/secrets');
const routes = require('./routes');
const { validarConsulta } = require('./middleware/validadores');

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
      callback(new Error('No permitido por CORS'));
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

  app.use('*', (req, res) => {
    res.status(404).json({
      error: 'Endpoint no encontrado',
      path: req.originalUrl,
      method: req.method
    });
  });

  app.use((error, req, res, next) => {
    if (error.message === 'No permitido por CORS') {
      return res.status(403).json({ error: 'CORS: Origin no permitido' });
    }

    // Petición mal formada (por ejemplo, un JSON incompleto). No se registra: el error incluye el cuerpo recibido
    if (error.status >= 400 && error.status < 500) {
      return res.status(error.status).json({ success: false, error: 'La petición no es válida' });
    }

    console.error('Error global:', error);
    res.status(500).json({
      error: 'Error interno del servidor',
      message: process.env.NODE_ENV === 'development' ? error.message : 'Something went wrong'
    });
  });

  return app;
}

module.exports = { createApp };
