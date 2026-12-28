/**
 * Diseño común de los correos, con los colores de la web. Usa tablas y estilos en línea,
 * que es lo que los programas de correo soportan bien
 */
const COLORS = { ink: '#10261d', mist: '#56665e', paper: '#ffffff', lobby: '#f1f4f0', seat: '#0b5c3f', soft: '#dcefe4' };

const escapeHtml = (text) =>
  String(text ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const layout = (title, content) => `<!DOCTYPE html>
<html lang="es">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${escapeHtml(title)}</title></head>
<body style="margin:0;padding:0;background:${COLORS.lobby};">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${COLORS.lobby};padding:24px 0;font-family:Arial,Helvetica,sans-serif;">
  <tr><td align="center">
    <table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;background:${COLORS.paper};border-radius:12px;overflow:hidden;">
      <tr><td style="background:${COLORS.ink};padding:20px 32px;">
        <table role="presentation" cellpadding="0" cellspacing="0"><tr>
          <td><img src="cid:logo" width="40" height="40" alt="" style="display:block;border-radius:10px;"></td>
          <td style="padding-left:12px;color:#ffffff;font-size:22px;font-weight:bold;">Parky Films</td>
        </tr></table>
      </td></tr>
      <tr><td style="padding:32px;color:${COLORS.ink};font-size:15px;line-height:1.6;">
        <h1 style="margin:0 0 16px;font-size:22px;line-height:1.3;">${escapeHtml(title)}</h1>
        ${content}
      </td></tr>
      <tr><td style="background:${COLORS.lobby};padding:16px 32px;font-size:12px;color:${COLORS.mist};">© ${new Date().getFullYear()} Parky Films</td></tr>
    </table>
  </td></tr>
</table>
</body>
</html>`;

const button = (url, label) =>
  `<p style="margin:0 0 24px;"><a href="${escapeHtml(url)}" style="background:${COLORS.seat};color:#ffffff;padding:14px 28px;text-decoration:none;border-radius:8px;font-weight:bold;display:inline-block;">${escapeHtml(label)}</a></p>`;

module.exports = { COLORS, escapeHtml, layout, button };
