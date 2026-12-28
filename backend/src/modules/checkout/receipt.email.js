/** Comprobante de compra. Sale después de guardar la compra: si falla, la compra no cambia */
const mailer = require('../../shared/email/mailer');
const { COLORS, escapeHtml } = require('../../shared/email/layout');
const { ticketName } = require('../holds/tickets');

const METHODS = {
  tarjeta: 'Tarjeta de prueba (modo demo)',
  paypal_demo: 'PayPal simulado (modo demo)',
  paypal: 'PayPal (entorno de pruebas)',
  puntos: 'Puntos'
};
const NOT_AN_INVOICE = 'Este comprobante no es una factura ni tiene valor tributario.';
const SHOW_ID = 'Si compraste entradas con tarifa reducida, muestra la identificación en la entrada del cine.';

const money = (amount) => `$${amount.toFixed(2)}`;
const longDate = (date) =>
  new Intl.DateTimeFormat('es-EC', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
    new Date(`${date}T00:00:00Z`)
  );

const productName = (line) =>
  [line.nombre, line.tamano?.nombre, ...line.extras.map((extra) => `+ ${extra.nombre}`)].filter(Boolean).join(' ');

/** El contenido como datos: de aquí salen la versión HTML y la de texto */
const summarize = (orderId, payment) => {
  const { funcion: showtime, ...purchase } = payment.compra;
  return {
    details: [
      ['Pedido', orderId],
      ...(showtime
        ? [
            ['Película', showtime.peliculaTitulo],
            ['Función', `${longDate(showtime.fecha)}, ${showtime.hora}`],
            ['Sala', showtime.sala],
            ['Asientos', purchase.entradas.map((ticket) => ticket.asiento).join(', ')]
          ]
        : []),
      ['Pago', METHODS[payment.metodo]]
    ],
    lines: [
      ...purchase.entradas.map((ticket) => [
        `Entrada ${ticketName(ticket.tipoEntrada)}, asiento ${ticket.asiento}${ticket.esVip ? ' VIP' : ''}`,
        money(ticket.precio)
      ]),
      ...purchase.productos.map((line) => [`${line.cantidad} × ${productName(line)}`, money(line.subtotal)])
    ],
    totals: [
      ['Subtotal', money(purchase.subtotal)],
      ['Cargo por servicio', money(purchase.cargoServicio)],
      ['Impuestos', money(purchase.impuestos)],
      ...(purchase.puntos.usados > 0
        ? [[`Descuento por ${purchase.puntos.usados} puntos`, `-${money(purchase.puntos.descuento)}`]]
        : [])
    ],
    total: money(purchase.total),
    earned: purchase.puntos.porGanar,
    reduced: purchase.entradas.some((ticket) => ticket.tipoEntrada !== 'adulto')
  };
};

const row = ([label, value], style = '') =>
  `<tr><td style="padding:6px 0;${style}">${escapeHtml(label)}</td><td align="right" style="padding:6px 0 6px 16px;white-space:nowrap;${style}">${escapeHtml(value)}</td></tr>`;

const detailRow = ([label, value]) =>
  `<tr><td valign="top" style="padding:4px 16px 4px 0;color:${COLORS.mist};">${label}</td><td style="padding:4px 0;font-weight:bold;">${escapeHtml(value)}</td></tr>`;

const table = (rows, style) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="${style}">${rows}</table>`;

const toHtml = (name, { details, lines, totals, total, earned, reduced }) => `
<p style="margin:0 0 16px;">Hola ${escapeHtml(name)}, tu compra está lista.</p>
${table(details.map(detailRow).join(''), `background:${COLORS.soft};border-radius:8px;padding:12px 16px;margin:0 0 24px;font-size:14px;`)}
${table(
  lines.map((line) => row(line)).join('') +
    totals.map((line, i) => row(line, `color:${COLORS.mist};${i === 0 ? `border-top:1px solid ${COLORS.soft};` : ''}`)).join('') +
    row(['Total', total], `border-top:2px solid ${COLORS.ink};font-size:18px;font-weight:bold;`),
  'margin:0 0 24px;font-size:14px;'
)}
${earned > 0 ? `<p style="margin:0 0 12px;">Ganaste ${earned} puntos con esta compra.</p>` : ''}
${reduced ? `<p style="margin:0 0 12px;">${SHOW_ID}</p>` : ''}
<p style="margin:0;font-size:13px;color:${COLORS.mist};">${NOT_AN_INVOICE}</p>`;

const toText = (name, { details, lines, totals, total, earned, reduced }) =>
  [
    `Hola ${name}, tu compra está lista.`,
    '',
    ...details.map(([label, value]) => `${label}: ${value}`),
    '',
    ...[...lines, ...totals, ['Total', total]].map(([label, value]) => `${label}: ${value}`),
    '',
    ...(earned > 0 ? [`Ganaste ${earned} puntos con esta compra.`] : []),
    ...(reduced ? [SHOW_ID] : []),
    NOT_AN_INVOICE
  ].join('\n');

const send = async (orderId, payment) => {
  if (!mailer.isConfigured()) return;
  const { nombre: name, email } = payment.compra.cliente;
  const summary = summarize(orderId, payment);
  await mailer.send({
    to: email,
    subject: `Tu compra en Parky Films${payment.compra.funcion ? `: ${payment.compra.funcion.peliculaTitulo}` : ''}`,
    title: 'Comprobante de compra',
    content: toHtml(name, summary),
    text: toText(name, summary)
  });
};

module.exports = { send };
