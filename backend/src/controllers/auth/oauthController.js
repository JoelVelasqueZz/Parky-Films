const { passport, googleDisponible } = require('../../config/passport');
const Sesion = require('../../models/Sesion');
const User = require('../../models/User');
const { datosDeUsuario } = require('./authController');

// Tiempo para que la app recoja la sesión al volver de Google
const PLAZO = 2 * 60 * 1000;

const alLogin = (res, motivo) =>
  res.redirect(`${process.env.FRONTEND_URL || 'http://localhost:4200'}/login?error=${motivo}`);

// Qué formas de entrar hay, además del correo
const providers = (req, res) => res.json({ success: true, data: { google: googleDisponible() } });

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
      console.error('❌ Error al entrar con Google:', error.message);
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

// Entregar la sesión a la app. Sirve una sola vez
const completarGoogle = async (req, res) => {
  try {
    const entrada = req.session.entrada;
    if (entrada) await new Promise((resolve, reject) => req.session.destroy((e) => e ? reject(e) : resolve()));

    const token = entrada && entrada.vence > Date.now() &&
      await Sesion.abrir(entrada.id, { recordar: entrada.recordar, googleId: entrada.googleId });
    if (!token) {
      return res.status(400).json({ success: false, error: 'No se pudo completar el acceso con Google. Inténtalo de nuevo.' });
    }

    res.json({
      success: true,
      message: '¡Bienvenido!',
      data: { token, user: datosDeUsuario(await User.findById(entrada.id)), contrasenaAnulada: entrada.contrasenaAnulada === true }
    });
  } catch (error) {
    console.error('❌ Error al completar el acceso con Google:', error);
    res.status(500).json({ success: false, error: 'Error interno del servidor' });
  }
};

module.exports = { providers, iniciarGoogle, volverDeGoogle, completarGoogle };
