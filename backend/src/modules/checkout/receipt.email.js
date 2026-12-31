/** Comprobante de compra. Sale después de guardar la compra: si falla, la compra no cambia */
const fs = require('fs');
const path = require('path');
const mailer = require('../../shared/email/mailer');
const { COLORS, escapeHtml } = require('../../shared/email/layout');
const { getSettings } = require('../../shared/settings/settings.service');
const { qrPng } = require('../../shared/ticket-code');
const { ticketName } = require('../holds/tickets');

const METHODS = {
  tarjeta: 'Tarjeta de prueba (modo demo)',
  paypal_demo: 'PayPal simulado (modo demo)',
  paypal: 'PayPal (entorno de pruebas)',
  puntos: 'Puntos'
};
/** Para qué sirve el QR de cada compra */
const TICKET = {
  show: 'Muestra este código QR en la entrada del cine. Vale para todo el grupo.',
  name: 'Código de entrada',
  alt: 'Código QR de tu entrada'
};
const TICKET_AND_SNACKS = { ...TICKET, show: `${TICKET.show} Con él también retiras tus snacks en el bar.` };
const SNACKS = {
  show: 'El día del retiro, muestra este código QR en el bar del cine para que preparemos tu pedido. Si no lo retiras, no se devuelve el dinero.',
  name: 'Código para el bar',
  alt: 'Código QR para retirar tus snacks'
};
const NOT_AN_INVOICE = 'Comprobante simulado: no es una factura del SRI ni tiene valor tributario.';
const SHOW_ID = 'Compraste entradas con tarifa reducida: te pediremos la identificación en la entrada del cine.';

const money = (amount) => `$${amount.toFixed(2)}`;
const longDate = (date) =>
  new Intl.DateTimeFormat('es-EC', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
    new Date(`${date}T00:00:00Z`)
  );

const productName = (line) =>
  [line.nombre, line.tamano?.nombre, ...line.extras.map((extra) => `+ ${extra.nombre}`)].filter(Boolean).join(' ');

/** El contenido como datos: de aquí salen la versión HTML y la de texto */
const summarize = (orderId, code, payment, minutes) => {
  const { funcion: showtime, ...purchase } = payment.compra;
  return {
    code,
    use: !showtime ? SNACKS : purchase.productos.length > 0 ? TICKET_AND_SNACKS : TICKET,
    movie: showtime?.peliculaTitulo,
    when: showtime && [longDate(showtime.fecha), showtime.hora],
    place: showtime && [showtime.sala, purchase.entradas.map((ticket) => ticket.asiento)],
    details: showtime
      ? [
          ['Función', `${longDate(showtime.fecha)}, ${showtime.hora}`],
          ['Sala', showtime.sala],
          [purchase.entradas.length === 1 ? 'Asiento' : 'Asientos', purchase.entradas.map((ticket) => ticket.asiento).join(', ')]
        ]
      : [],
    lines: [
      ...purchase.entradas.map((ticket) => [
        `Entrada ${ticketName(ticket.tipoEntrada)}, asiento ${ticket.asiento}${ticket.esVip ? ' VIP' : ''}`,
        money(ticket.precio)
      ]),
      ...purchase.productos.map((line) => [`${line.cantidad} × ${productName(line)}`, money(line.subtotal)])
    ],
    // Las líneas ya van rebajadas: esto solo dice por qué
    promotions: (purchase.promociones ?? []).map(({ nombre, ahorro }) => `${nombre}: ahorraste ${money(ahorro)}`),
    totals: [
      ['Subtotal', money(purchase.subtotal)],
      ['Cargo por servicio', money(purchase.cargoServicio)],
      ['Impuestos', money(purchase.impuestos)],
      ...(purchase.puntos.usados > 0
        ? [[`Descuento por ${purchase.puntos.usados} puntos`, `-${money(purchase.puntos.descuento)}`]]
        : [])
    ],
    total: money(purchase.total),
    reference: [
      ['Pago', METHODS[payment.metodo]],
      ['Pedido', orderId]
    ],
    alert: purchase.entradas.some((ticket) => ticket.tipoEntrada !== 'adulto') ? SHOW_ID : null,
    notes: [
      ...(purchase.puntos.porGanar > 0 ? [`Ganaste ${purchase.puntos.porGanar} puntos con esta compra.`] : []),
      ...(showtime ? [`Puedes cancelar desde Mis compras hasta ${minutes} minutos antes de la función.`] : []),
      NOT_AN_INVOICE
    ]
  };
};

// ==================== HTML ====================

const table = (rows, style) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="${style}">${rows}</table>`;
const CARD = `background:${COLORS.lobby};border-radius:16px;margin:0 0 20px;text-align:left;`;
const heading = (text) => `<p style="margin:0 0 12px;font-size:17px;font-weight:bold;">${text}</p>`;

const alertCard = (text) =>
  table(
    `<tr><td style="padding:14px 18px;font-size:14px;font-weight:bold;color:${COLORS.amber};">${text}</td></tr>`,
    `background:${COLORS.marquee};border-radius:16px;margin:0 0 20px;text-align:left;`
  );

const seat = (name) =>
  `<span style="display:inline-block;margin:0 6px 6px 0;padding:5px 12px;border-radius:8px;background:${COLORS.ink};color:#ffffff;font-weight:bold;">${escapeHtml(name)}</span>`;

/** La misma entrada amarilla de la web y la app: arriba la función, y bajo la línea de corte el QR */
const ticketCard = ({ code, use, movie, when, place }, hasPoster) =>
  table(
    `${
      movie
        ? `<tr>
      ${hasPoster ? '<td width="120" valign="top" style="padding:22px 0 22px 22px;"><img src="cid:poster" width="120" alt="" style="display:block;width:120px;border-radius:10px;"></td>' : ''}
      <td valign="top" style="padding:22px;text-align:left;">
        <p style="margin:0 0 12px;font-size:20px;line-height:1.25;font-weight:bold;">${escapeHtml(movie)}</p>
        <p style="margin:0;font-weight:bold;">${escapeHtml(when[0])}</p>
        <p style="margin:0 0 8px;font-size:42px;line-height:1.1;font-weight:bold;">${escapeHtml(when[1])}</p>
        <p style="margin:0 0 8px;font-weight:bold;">${escapeHtml(place[0])}</p>
        ${place[1].map(seat).join('')}
      </td>
    </tr>`
        : ''
    }
    <tr><td colspan="2" align="center" style="padding:24px 16px;${movie ? 'border-top:2px dashed #7a6a2c;' : ''}">
      <img src="cid:qr" width="200" height="200" alt="${use.alt}" style="display:block;border-radius:12px;background:#ffffff;">
      <p style="margin:14px 0 0;font-size:14px;">${use.name}</p>
      <p style="margin:2px 0 0;font-size:24px;font-weight:bold;letter-spacing:3px;">${code}</p>
    </td></tr>`,
    `background:${COLORS.ticket};color:${COLORS.ink};border-radius:20px;margin:0 0 20px;`
  );

const row = ([label, value], style = '') =>
  `<tr><td style="padding:6px 0;${style}">${escapeHtml(label)}</td><td align="right" style="padding:6px 0 6px 16px;white-space:nowrap;${style}">${escapeHtml(value)}</td></tr>`;

const purchaseCard = ({ lines, promotions, totals, total, reference }) =>
  table(
    `<tr><td style="padding:18px;">
      ${heading('Detalle de la compra')}
      ${table(
        lines.map((line) => row(line)).join('') +
          totals.map((line, i) => row(line, `color:${COLORS.mist};${i === 0 ? `border-top:1px solid ${COLORS.line};` : ''}`)).join('') +
          row(['Total', total], `border-top:2px solid ${COLORS.ink};font-size:20px;font-weight:bold;`),
        'font-size:14px;'
      )}
      ${promotions.map((text) => `<p style="margin:10px 0 0;padding:8px 12px;border-radius:8px;background:${COLORS.ticket};color:${COLORS.ink};font-size:14px;font-weight:bold;">${escapeHtml(text)}</p>`).join('')}
      <p style="margin:14px 0 0;font-size:12px;line-height:1.7;color:${COLORS.mist};word-break:break-all;">${reference
        .map(([label, value]) => `${label}: ${escapeHtml(value)}`)
        .join('<br>')}</p>
    </td></tr>`,
    CARD
  );

const toHtml = (summary, hasPoster) => {
  const { use, alert, notes } = summary;
  return `
<p style="margin:0 0 20px;">${use.show}</p>
${ticketCard(summary, hasPoster)}
${alert ? alertCard(alert) : ''}
${purchaseCard(summary)}
${notes.map((note) => `<p style="margin:0 0 8px;font-size:13px;color:${COLORS.mist};">${note}</p>`).join('')}`;
};

const toText = (title, { code, use, movie, details, lines, promotions, totals, total, reference, alert, notes }) =>
  [
    title,
    `${use.name}: ${code}. ${use.show}`,
    ...(alert ? [alert] : []),
    '',
    ...[...(movie ? [['Película', movie]] : []), ...details].map(([label, value]) => `${label}: ${value}`),
    '',
    ...[...lines, ...totals, ['Total', total], ...reference].map(([label, value]) => `${label}: ${value}`),
    ...promotions,
    '',
    ...notes
  ].join('\n');

// ==================== ENVÍO ====================

const PUBLIC = path.join(__dirname, '..', '..', '..', 'public');

/** El póster va dentro del correo, si es una imagen del catálogo. Uno de otra página se queda fuera */
const findPoster = (poster) => {
  if (!/^\/?assets\/[\w./-]+\.(jpe?g|png)$/i.test(poster ?? '')) return null;
  const file = path.join(PUBLIC, poster);
  return file.startsWith(path.join(PUBLIC, 'assets') + path.sep) && fs.existsSync(file) ? file : null;
};

const send = async (orderId, code, payment) => {
  if (!mailer.isConfigured()) return;
  const { cliente: client, funcion: showtime } = payment.compra;
  const { cancelacionMinutos } = await getSettings();
  const summary = summarize(orderId, code, payment, cancelacionMinutos);
  const poster = findPoster(showtime?.peliculaPoster);
  const title = `${client.nombre.split(' ')[0]}, tu compra está lista`;
  await mailer.send({
    to: client.email,
    subject: `Tu compra en Parky Films${showtime ? `: ${showtime.peliculaTitulo}` : ''}`,
    title,
    content: toHtml(summary, Boolean(poster)),
    text: toText(title, summary),
    images: [
      { cid: 'qr', filename: showtime ? 'entrada-qr.png' : 'bar-qr.png', content: await qrPng(code, !showtime) },
      ...(poster ? [{ cid: 'poster', filename: path.basename(poster), path: poster }] : [])
    ]
  });
};

module.exports = { send };
