const mailer = require('../../shared/email/mailer');
const { COLORS, escapeHtml, button } = require('../../shared/email/layout');

const NOTE = `font-size:13px;color:${COLORS.mist};`;

const content = (name, url) => `
<p style="margin:0 0 12px;">Hola ${escapeHtml(name)}, recibimos una solicitud para cambiar la contraseña de tu cuenta.</p>
<p style="margin:0 0 24px;">El enlace funciona una sola vez y vence en 1 hora.</p>
${button(url, 'Elegir nueva contraseña')}
<p style="margin:0 0 8px;${NOTE}">Si el botón no funciona, copia este enlace en tu navegador:</p>
<p style="margin:0 0 24px;font-size:13px;word-break:break-all;"><a href="${escapeHtml(url)}" style="color:${COLORS.seat};">${escapeHtml(url)}</a></p>
<p style="margin:0;${NOTE}">Si no pediste este cambio, ignora este correo: tu contraseña no se modifica.</p>`;

/**
 * Envía el enlace de recuperación. Corre después de responder: así ni la respuesta ni el tiempo que tarda
 * revelan si el correo está registrado. Sin correo configurado, solo lo muestra en la terminal de desarrollo
 */
const send = async ({ token, email, nombre }) => {
  const url = `${process.env.FRONTEND_URL || 'http://localhost:4200'}/reset-password/${token}`;

  if (!mailer.isConfigured()) {
    // El enlace permite entrar a la cuenta: solo se muestra en la terminal de quien desarrolla
    console.warn(
      process.env.NODE_ENV === 'development'
        ? `\nCorreo sin configurar. Enlace para restablecer la contraseña (vence en 1 hora):\n${url}\n`
        : 'Correo sin configurar: no se envió el enlace de recuperación.'
    );
    return;
  }

  await mailer.send({
    to: email,
    subject: 'Restablece tu contraseña de Parky Films',
    title: 'Restablece tu contraseña',
    content: content(nombre, url),
    text: `Para elegir una nueva contraseña entra a: ${url}\nEl enlace vence en 1 hora. Si no lo pediste, ignora este correo.`
  });
};

module.exports = { send };
