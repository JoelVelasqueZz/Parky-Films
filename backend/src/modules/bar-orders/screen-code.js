/**
 * El código de la pantalla del bar. Lo firma el servidor y cambia cada 30 segundos, así una foto no sirve:
 * se acepta el de ahora y el anterior
 */
const { createHmac } = require('crypto');
const { getSecret } = require('../../shared/config/secrets');

const WINDOW_SECONDS = 30;
const ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
const LENGTH = 6;

const window = (now) => Math.floor(now / 1000 / WINDOW_SECONDS);

const codeFor = (number) => {
  const digest = createHmac('sha256', getSecret('JWT_SECRET')).update(`bar-qr:${number}`).digest();
  return Array.from({ length: LENGTH }, (_, i) => ALPHABET[digest[i] % ALPHABET.length]).join('');
};

/** El código vigente y cuántos segundos faltan para el siguiente */
const current = (now = Date.now()) => ({
  codigo: codeFor(window(now)),
  segundos: WINDOW_SECONDS - (Math.floor(now / 1000) % WINDOW_SECONDS)
});

const isValid = (code, now = Date.now()) => {
  const text = String(code).trim().toUpperCase();
  return text === codeFor(window(now)) || text === codeFor(window(now) - 1);
};

module.exports = { current, isValid };
