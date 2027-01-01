/**
 * Diseño común de los correos, con los colores de la web. Usa tablas y estilos en línea,
 * que es lo que los programas de correo soportan bien
 */
const COLORS = {
  ink: '#10261d',
  mist: '#56665e',
  paper: '#ffffff',
  lobby: '#f1f4f0',
  line: '#d5ddd6',
  seat: '#0b5c3f',
  ticket: '#ffd23f',
  marquee: '#fff1c2',
  amber: '#6b4e00'
};

const escapeHtml = (text) =>
  String(text ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const layout = (title, content) => `<!DOCTYPE html>
<html lang="es">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${escapeHtml(title)}</title></head>
<body style="margin:0;padding:0;background:${COLORS.lobby};">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${COLORS.lobby};padding:24px 0;font-family:Arial,Helvetica,sans-serif;">
  <tr><td align="center">
    <table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;background:${COLORS.paper};border-radius:20px;overflow:hidden;">
      <tr><td align="center" style="background:${COLORS.ink};padding:28px 24px 24px;">
        <img src="cid:logo" width="64" height="64" alt="" style="display:block;border-radius:16px;">
        <p style="margin:12px 0 0;color:#ffffff;font-size:22px;font-weight:bold;">Parky Films</p>
      </td></tr>
      <tr><td align="center" style="padding:32px 24px 24px;color:${COLORS.ink};font-size:15px;line-height:1.6;text-align:center;">
        <h1 style="margin:0 0 12px;font-size:26px;line-height:1.25;">${escapeHtml(title)}</h1>
        ${content}
      </td></tr>
      <tr><td style="background:${COLORS.lobby};padding:16px 24px;font-size:12px;text-align:center;color:${COLORS.mist};">Parky Films es un proyecto académico: el cine no existe y no se cobra dinero real.</td></tr>
    </table>
  </td></tr>
</table>
</body>
</html>`;

const button = (url, label) =>
  `<p style="margin:0 0 24px;"><a href="${escapeHtml(url)}" style="background:${COLORS.seat};color:#ffffff;padding:14px 28px;text-decoration:none;border-radius:999px;font-weight:bold;display:inline-block;">${escapeHtml(label)}</a></p>`;

module.exports = { COLORS, escapeHtml, layout, button };
