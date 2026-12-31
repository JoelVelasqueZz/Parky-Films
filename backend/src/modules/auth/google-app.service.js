/**
 * Entrar con Google desde la app Android. El teléfono le pide a Google un token firmado y aquí se comprueba.
 * El token lleva un valor de un solo uso que entregó esta API: así no se puede volver a usar uno ajeno.
 */
const { randomBytes } = require('crypto');
const { OAuth2Client } = require('google-auth-library');
const { googleDisponible } = require('./passport');
const google = require('./google.service');
const sessions = require('./sessions.service');
const users = require('../users/users.repository');
const { userData } = require('./auth.service');
const { badRequest, conflict, forbidden } = require('../../shared/errors');

const PLAZO = 5 * 60 * 1000;
const MAXIMO = 10000;

// En memoria: si el servidor se reinicia, la app pide otro
const pendientes = new Map();
const cliente = new OAuth2Client();

const MOTIVOS = {
  correo_sin_verificar: ['GOOGLE_EMAIL_UNVERIFIED', 'Google no confirma que ese correo sea tuyo. Entra con tu correo y contraseña.'],
  cuenta_inactiva: ['ACCOUNT_DISABLED', 'Esta cuenta está desactivada. Pide a un administrador que la active.'],
  otra_cuenta_google: ['GOOGLE_OTHER_ACCOUNT', 'Ese correo ya está enlazado con otra cuenta de Google.']
};

const rechazo = () => badRequest('No se pudo completar el acceso con Google. Inténtalo de nuevo.', 'OAUTH_FAILED');

const clientId = () => {
  if (!googleDisponible()) throw conflict('Por ahora no se puede entrar con Google. Usa tu correo.', 'GOOGLE_UNAVAILABLE');
  return process.env.GOOGLE_CLIENT_ID.trim();
};

const crearNonce = () => {
  const id = clientId();
  const ahora = Date.now();
  // El más antiguo va primero: se quitan los vencidos y, si aun así no cabe otro, el que menos le queda
  for (const [nonce, vence] of pendientes) {
    if (vence > ahora && pendientes.size < MAXIMO) break;
    pendientes.delete(nonce);
  }
  const nonce = randomBytes(24).toString('base64url');
  pendientes.set(nonce, ahora + PLAZO);
  return { nonce, clientId: id };
};

/** Sirve una vez: se borra al usarlo, también si ya venció */
const gastarNonce = (nonce) => {
  const vence = pendientes.get(nonce);
  return pendientes.delete(nonce) && vence > Date.now();
};

const verificar = async (idToken) => {
  const audience = clientId();
  if (typeof idToken !== 'string') throw rechazo();
  try {
    // Comprueba la firma, el emisor, el destinatario y el vencimiento
    return (await cliente.verifyIdToken({ idToken, audience })).getPayload();
  } catch (error) {
    console.error('Token de Google rechazado:', error.message.split(':')[0]);
    throw rechazo();
  }
};

const entrar = async (idToken) => {
  const perfil = await verificar(idToken);
  if (!gastarNonce(perfil.nonce)) throw rechazo();

  const cuenta = await google.signIn({
    providerId: perfil.sub,
    email: perfil.email,
    verificado: perfil.email_verified === true,
    nombre: perfil.name,
    avatar: perfil.picture
  });
  if (cuenta.motivo) {
    const [code, message] = MOTIVOS[cuenta.motivo];
    throw forbidden(message, code);
  }

  const token = await sessions.open(cuenta.id, { remember: true, googleId: perfil.sub });
  if (!token) throw rechazo();
  return { token, user: userData(await users.findById(cuenta.id)), contrasenaAnulada: cuenta.contrasenaAnulada === true };
};

module.exports = { crearNonce, entrar };
