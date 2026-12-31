/** El código de una compra y su QR. El QR lleva solo el código, sin datos personales */
const { randomInt } = require('crypto');
const QRCode = require('qrcode');

// Sin 0, O, 1, I ni L: se confunden al leerlos o escribirlos a mano
const ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
const LENGTH = 10;
/** Dicen qué es, y con qué versión del formato: una entrada (que también retira sus snacks) o solo snacks */
const TICKET = 'PF-T1:';
const SNACKS = 'PF-S1:';

const newCode = () => Array.from({ length: LENGTH }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');

const qrContent = (code, onlySnacks = false) => (onlySnacks ? SNACKS : TICKET) + code;

/** El código que hay en lo leído o escrito, o null si no tiene la forma de uno */
const readCode = (text) => {
  const code = String(text).trim().toUpperCase().replace(/^PF-[TS]1:/, '').replace(/[\s-]/g, '');
  return code.length === LENGTH && [...code].every((char) => ALPHABET.includes(char)) ? code : null;
};

const OPTIONS = { errorCorrectionLevel: 'M', margin: 3, width: 480 };
const qrPng = (code, onlySnacks) => QRCode.toBuffer(qrContent(code, onlySnacks), OPTIONS);
/** El dibujo de un contenido ya armado */
const qrImage = (content) => QRCode.toDataURL(content, OPTIONS);
const qrDataUrl = (code) => qrImage(qrContent(code));

module.exports = { newCode, readCode, qrContent, qrPng, qrImage, qrDataUrl };
