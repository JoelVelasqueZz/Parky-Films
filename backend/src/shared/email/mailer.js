/** Envío de correos. Se configura con EMAIL_SERVICE, EMAIL_USER y EMAIL_PASSWORD */
const path = require('path');
const nodemailer = require('nodemailer');
const { layout } = require('./layout');

const isConfigured = () => {
  const { EMAIL_USER: user, EMAIL_PASSWORD: password } = process.env;
  return Boolean(user && password && !/tu_app_password/i.test(password));
};

// Un servidor de correo que no contesta no puede dejar el envío colgado
const TIMEOUTS = { connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 20000 };

const createTransporter = () =>
  nodemailer.createTransport({
    service: process.env.EMAIL_SERVICE || 'gmail',
    auth: { user: process.env.EMAIL_USER, pass: process.env.EMAIL_PASSWORD },
    ...TIMEOUTS
  });

/** `content` es el HTML del cuerpo; la cabecera con el logo y el pie se agregan aquí. `images` se ven con cid: */
const send = ({ to, subject, text, title, content, images = [] }) =>
  createTransporter().sendMail({
    from: `"Parky Films" <${process.env.EMAIL_USER}>`,
    to,
    subject,
    text,
    html: layout(title, content),
    // Va dentro del correo: así se ve aunque el cine solo exista en este equipo
    attachments: [{ filename: 'parky-films.png', path: path.join(__dirname, 'logo.png'), cid: 'logo' }, ...images].map((image) => ({
      ...image,
      contentDisposition: 'inline'
    }))
  });

module.exports = { isConfigured, send };
