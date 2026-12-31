// Límites de intentos en las rutas de acceso. Los contadores viven en memoria: se reinician con el servidor.
const rateLimit = require('express-rate-limit');

const MINUTO = 60 * 1000;

const correo = (req) => String(req.body?.email ?? '').trim().toLowerCase();

const limite = (minutos, max, opciones = {}) => rateLimit({
  windowMs: minutos * MINUTO,
  max,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    code: 'TOO_MANY_REQUESTS',
    error: `Demasiados intentos. Vuelve a probar en ${minutos === 60 ? '1 hora' : `${minutos} minutos`}.`
  },
  ...opciones
});

const soloFallos = { skipSuccessfulRequests: true };

module.exports = {
  // Por correo y equipo: frena a quien prueba contraseñas sin dejar fuera al dueño en otro equipo
  loginPorCorreo: limite(15, 5, { ...soloFallos, keyGenerator: (req) => `${req.ip}|${correo(req)}` }),
  // Por equipo: frena a quien prueba muchos correos
  loginPorEquipo: limite(15, 30, soloFallos),
  registro: limite(15, 30),
  googleNonce: limite(15, 60),
  googleToken: limite(15, 30, soloFallos),
  recuperacionPorCorreo: limite(60, 3, { keyGenerator: correo }),
  recuperacionPorEquipo: limite(60, 10),
  enlace: limite(15, 30, soloFallos),
  // Por cuenta: cada compra manda un correo a la dirección que se escriba
  compra: limite(15, 30, { keyGenerator: (req) => String(req.user.id) }),
  // Por cuenta: el código de la pantalla del bar es corto y no se debe poder adivinar a fuerza de intentos
  retiro: limite(15, 20, { keyGenerator: (req) => String(req.user.id) }),
  // Se puede escribir sin cuenta: se limita por equipo
  soporte: limite(60, 10),
  cambioDeContrasena: limite(15, 5, { ...soloFallos, keyGenerator: (req) => String(req.user.id) })
};
