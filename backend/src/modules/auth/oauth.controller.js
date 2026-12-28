const { passport, googleDisponible } = require('./passport');
const sessions = require('./sessions.service');
const users = require('../users/users.repository');
const { badRequest } = require('../../shared/errors');
const { userData } = require('./auth.service');

// Tiempo para que la app recoja la sesión al volver de Google
const PLAZO = 2 * 60 * 1000;

const alLogin = (res, motivo) =>
  res.redirect(`${process.env.FRONTEND_URL || 'http://localhost:4200'}/login?error=${motivo}`);

// Qué formas de entrar hay, además del correo
const providers = (req, res) => res.json({ data: { google: googleDisponible() } });

// Ir a Google
const iniciarGoogle = (req, res, next) => {
  if (!googleDisponible()) return alLogin(res, 'google_no_disponible');

  req.session.recordar = req.query.recordar === '1';
  passport.authenticate('google', { scope: ['profile', 'email'], session: false })(req, res, next);
};

// Volver de Google. No se pone ningún token en la dirección: la app lo pide después con la cookie
const volverDeGoogle = (req, res, next) => {
  if (!googleDisponible()) return alLogin(res, 'google_no_disponible');
  const recordar = req.session.recordar === true;

  passport.authenticate('google', { session: false }, (error, cuenta, info) => {
    if (error) {
      console.error('Error al entrar con Google:', error.message);
      return alLogin(res, 'oauth_error');
    }
    if (!cuenta) {
      return alLogin(res, req.query.error === 'access_denied' ? 'access_denied' : info?.motivo || 'oauth_failed');
    }

    req.session.regenerate((fallo) => {
      if (fallo) return next(fallo);
      req.session.entrada = { ...cuenta, recordar, vence: Date.now() + PLAZO };
      req.session.save((errorAlGuardar) => {
        if (errorAlGuardar) return next(errorAlGuardar);
        res.redirect(`${process.env.FRONTEND_URL || 'http://localhost:4200'}/auth/oauth/callback`);
      });
    });
  })(req, res, next);
};

// Entregar la sesión a la app
const completarGoogle = async (req, res) => {
  const entrada = req.session.entrada;
  // Sirve una sola vez: la sesión temporal se borra antes de entregar el token
  if (entrada) {
    await new Promise((resolve, reject) => req.session.destroy((error) => (error ? reject(error) : resolve())));
  }

  const token =
    entrada &&
    entrada.vence > Date.now() &&
    (await sessions.open(entrada.id, { remember: entrada.recordar, googleId: entrada.googleId }));
  if (!token) throw badRequest('No se pudo completar el acceso con Google. Inténtalo de nuevo.', 'OAUTH_FAILED');

  res.json({
    data: {
      token,
      user: userData(await users.findById(entrada.id)),
      contrasenaAnulada: entrada.contrasenaAnulada === true
    }
  });
};

module.exports = { providers, iniciarGoogle, volverDeGoogle, completarGoogle };
