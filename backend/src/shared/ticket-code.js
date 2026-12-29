/** El código de una compra con entradas y su QR. El QR lleva solo el código, sin datos personales */
const { randomInt } = require('crypto');
const QRCode = require('qrcode');

// Sin 0, O, 1, I ni L: se confunden al leerlos o escribirlos a mano
const ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
const LENGTH = 10;
/** Dice que es una entrada y con qué versión del formato: el QR del bar será otro */
const PREFIX = 'PF-T1:';

const newCode = () => Array.from({ length: LENGTH }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');

const qrContent = (code) => PREFIX + code;

/** El código que hay en lo leído o escrito, o null si no tiene la forma de una entrada */
const readCode = (text) => {
  const code = String(text).trim().toUpperCase().replace(PREFIX, '').replace(/[\s-]/g, '');
  return code.length === LENGTH && [...code].every((char) => ALPHABET.includes(char)) ? code : null;
};

const OPTIONS = { errorCorrectionLevel: 'M', margin: 3, width: 480 };
const qrPng = (code) => QRCode.toBuffer(qrContent(code), OPTIONS);
const qrDataUrl = (code) => QRCode.toDataURL(qrContent(code), OPTIONS);

module.exports = { newCode, readCode, qrContent, qrPng, qrDataUrl };
