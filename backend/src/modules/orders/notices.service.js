/** Correos de una compra: el comprobante y los avisos del cine. Si fallan, la tarea de cada minuto los reintenta */
const changes = require('./changes.repository');
const payments = require('../checkout/payments.repository');
const receipt = require('../checkout/receipt.email');
const mailer = require('../../shared/email/mailer');
const { escapeHtml } = require('../../shared/email/layout');

const longDate = (date) =>
  new Intl.DateTimeFormat('es-EC', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(
    new Date(`${date}T00:00:00Z`)
  );
const when = (date, time, room) => `${longDate(date)}, ${time}, ${room}`;

/** Asunto, título y párrafos de lo que cambió el cine */
const composeChange = (notice) => {
  const name = notice.nombreCliente?.split(' ')[0] ?? 'Hola';
  const link = `${process.env.FRONTEND_URL || 'http://localhost:4200'}/order/${notice.ordenId}`;
  if (notice.tipo === 'cancelacion') {
    return {
      subject: `Se canceló tu función de ${notice.peliculaTitulo}`,
      title: `${name}, cancelamos tu función`,
      lines: [
        `«${notice.peliculaTitulo}» del ${when(notice.fecha, notice.hora, notice.sala)} no se va a proyectar.`,
        ...(notice.motivoCancelacion ? [`Motivo: ${notice.motivoCancelacion}`] : []),
        ...(notice.reembolsoMonto > 0 ? [`Te devolvemos $${notice.reembolsoMonto.toFixed(2)} al mismo medio de pago.`] : []),
        ...(notice.puntosUsados > 0 ? ['Los puntos que usaste vuelven a tu cuenta.'] : []),
        `Detalle: ${link}`
      ]
    };
  }
  return {
    subject: `Cambió el horario de ${notice.peliculaTitulo}`,
    title: `${name}, movimos tu función`,
    lines: [
      `«${notice.peliculaTitulo}» estaba el ${when(notice.fechaAnterior, notice.horaAnterior, notice.salaAnterior)}.`,
      `Ahora es el ${when(notice.fecha, notice.hora, notice.sala)}.`,
      `Motivo: ${notice.motivo}`,
      'Tu entrada sigue valiendo. Si el nuevo horario no te sirve, pide el reembolso total antes de que empiece.',
      `Responder: ${link}`
    ]
  };
};

const compose = async (notice) => {
  if (notice.tipo === 'compra') {
    return receipt.compose(notice.ordenId, notice.codigoEntrada, await payments.findByOrder(notice.ordenId));
  }
  const { subject, title, lines } = composeChange(notice);
  return {
    subject,
    title,
    text: [title, ...lines].join('\n\n'),
    content: lines.map((line) => `<p style="margin:0 0 14px;">${escapeHtml(line)}</p>`).join('')
  };
};

const send = async (notice) => {
  if (!(await changes.claimNotice(notice.id))) return;
  try {
    await mailer.send({ to: notice.emailCliente, ...(await compose(notice)) });
  } catch (error) {
    await changes.releaseNotice(notice.id);
    // Sin la dirección: el mensaje del error puede llevarla
    console.error(`No se pudo enviar un correo (${notice.tipo}):`, error.code || error.name);
  }
};

/** Los de una compra, o todos los que faltan */
const sendPending = async (orderId = null) => {
  if (!mailer.isConfigured()) return;
  for (const notice of await changes.findPendingNotices(orderId)) await send(notice);
};

module.exports = { sendPending };
