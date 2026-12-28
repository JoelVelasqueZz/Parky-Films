const nodemailer = require('nodemailer');

const correoConfigurado = () => {
  const user = process.env.EMAIL_USER;
  const pass = process.env.EMAIL_PASSWORD;
  return Boolean(user && pass && !/tu_app_password/i.test(pass));
};

// Configuración del transporter de email (variables EMAIL_SERVICE, EMAIL_USER, EMAIL_PASSWORD)
const createEmailTransporter = () => {
  return nodemailer.createTransport({
    service: process.env.EMAIL_SERVICE || 'gmail',
    auth: {
      user: process.env.EMAIL_USER,
      pass: process.env.EMAIL_PASSWORD
    }
  });
};

const escaparHtml = (texto) =>
  String(texto).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
  );

// Correo con la identidad de Parky Films: colores sólidos y estructura de tablas, que es lo que los clientes de correo soportan bien
const armarCorreoRecuperacion = (nombre, resetUrl) => `
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3f2f7;padding:24px 0;font-family:Arial,Helvetica,sans-serif;">
  <tr><td align="center">
    <table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;background:#ffffff;border-radius:12px;overflow:hidden;">
      <tr><td style="background:#15132f;padding:24px 32px;color:#ffffff;font-size:22px;font-weight:bold;">Parky Films</td></tr>
      <tr><td style="padding:32px;color:#1c1a3d;">
        <h1 style="margin:0 0 16px;font-size:22px;">Restablece tu contraseña</h1>
        <p style="margin:0 0 12px;line-height:1.6;">Hola ${escaparHtml(nombre || '')}, recibimos una solicitud para cambiar la contraseña de tu cuenta.</p>
        <p style="margin:0 0 24px;line-height:1.6;">El enlace funciona una sola vez y vence en 1 hora.</p>
        <p style="margin:0 0 24px;"><a href="${resetUrl}" style="background:#d9304f;color:#ffffff;padding:14px 28px;text-decoration:none;border-radius:8px;font-weight:bold;display:inline-block;">Elegir nueva contraseña</a></p>
        <p style="margin:0 0 8px;font-size:13px;color:#6b6a84;">Si el botón no funciona, copia este enlace en tu navegador:</p>
        <p style="margin:0 0 24px;font-size:13px;word-break:break-all;"><a href="${resetUrl}" style="color:#1c1a3d;">${resetUrl}</a></p>
        <p style="margin:0;font-size:13px;color:#6b6a84;">Si no pediste este cambio, ignora este correo: tu contraseña no se modifica.</p>
      </td></tr>
      <tr><td style="background:#f3f2f7;padding:16px 32px;font-size:12px;color:#6b6a84;">© ${new Date().getFullYear()} Parky Films</td></tr>
    </table>
  </td></tr>
</table>`;

/**
 * Crear el enlace y enviarlo. Corre después de responder: así ni la respuesta ni el tiempo que tarda
 * revelan si el correo está registrado.
 */

/** Envía el enlace de recuperación. Sin correo configurado solo lo muestra en la terminal de desarrollo */
const send = async ({ token, email, nombre }) => {
  const resetUrl = `${process.env.FRONTEND_URL || 'http://localhost:4200'}/reset-password/${token}`;

  if (!correoConfigurado()) {
    // El enlace permite entrar a la cuenta: solo se muestra en la terminal de quien desarrolla
    console.warn(
      process.env.NODE_ENV === 'development'
        ? `\nCorreo sin configurar. Enlace para restablecer la contraseña (vence en 1 hora):\n${resetUrl}\n`
        : 'Correo sin configurar: no se envió el enlace de recuperación.'
    );
    return;
  }

  await createEmailTransporter().sendMail({
    from: `"Parky Films" <${process.env.EMAIL_USER}>`,
    to: email,
    subject: 'Restablece tu contraseña de Parky Films',
    text: `Para elegir una nueva contraseña entra a: ${resetUrl}\nEl enlace vence en 1 hora. Si no lo pediste, ignora este correo.`,
    html: armarCorreoRecuperacion(nombre, resetUrl)
  });
};

module.exports = { send };
