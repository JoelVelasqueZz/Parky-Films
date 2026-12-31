/**
 * El precio de una compra. Solo se usa lo que dice la base: del cliente llegan qué asientos, qué productos y
 * cuántos puntos, nunca un monto. Todo se suma en centavos
 */
const holds = require('../holds/holds.repository');
const bar = require('../bar/bar.repository');
const points = require('../points/points.service');
const { ticketCents, ticketName } = require('../holds/tickets');
const { getSettings, totalsInCents } = require('../../shared/settings/settings.service');
const { ApiError, badRequest, conflict } = require('../../shared/errors');

const cents = (amount) => Math.round(amount * 100);
const dollars = (amount) => amount / 100;
/** Sobre este total (USD) una factura no puede ir a «Consumidor final» */
const BILLING_LIMIT = 50;

const sum = (list, value) => list.reduce((total, item) => total + value(item), 0);

const holdExpired = () => conflict('El tiempo para pagar terminó y tus asientos quedaron libres. Elígelos otra vez', 'HOLD_EXPIRED');

/** Las entradas de la reserva, siempre que siga vigente y sea de quien compra */
const quoteTickets = async (userId, holdId, settings, db) => {
  const hold = await holds.findDetail(holdId, db);
  if (!hold || hold.usuarioId !== userId || !hold.vigente || hold.asientos.length === 0) throw holdExpired();
  if (hold.estado === 'en_pago') throw conflict('Hay un pago en proceso con tus asientos. Espera a que termine', 'PAYMENT_IN_PROGRESS');
  if (!hold.funcion.aLaVenta) throw conflict('Esta función ya no está a la venta', 'SHOWTIME_UNAVAILABLE');

  return {
    funcion: hold.funcion,
    vence: hold.vence,
    horaServidor: hold.horaServidor,
    entradas: hold.asientos.map(({ precioAsiento, ...seat }) => ({
      ...seat,
      tipoNombre: ticketName(seat.tipoEntrada),
      precio: dollars(ticketCents(precioAsiento, seat.tipoEntrada, settings))
    }))
  };
};

/** Un producto del bar con sus opciones, o el motivo por el que no se puede vender */
const quoteProduct = (product, { cantidad, tamanoId, extrasIds, notas }) => {
  if (!product || !product.disponible) return { problem: `${product?.nombre ?? 'Un producto'} ya no está disponible` };

  const size = product.tamanos.find((item) => item.id === tamanoId) ?? null;
  if (product.tamanos.length > 0 && !size) return { problem: `Elige un tamaño disponible para ${product.nombre}` };
  if (tamanoId && !size) return { problem: `El tamaño elegido de ${product.nombre} ya no existe` };
  const extras = product.extras.filter((item) => extrasIds.includes(item.id));
  if (extras.length < extrasIds.length) return { problem: `Un extra de ${product.nombre} ya no está disponible` };

  // Un tamaño tiene su propio precio; sin tamaños, los combos llevan descuento
  const discount = product.esCombo ? cents(product.descuento ?? 0) : 0;
  const base = size ? cents(size.precio) : Math.max(0, cents(product.precio) - discount);
  const unit = base + sum(extras, (extra) => cents(extra.precio));
  return {
    line: {
      productoId: product.id,
      nombre: product.nombre,
      categoria: product.categoria,
      imagen: product.imagen,
      esCombo: product.esCombo,
      cantidad,
      tamano: size,
      extras,
      notas: notas || null,
      precioUnitario: dollars(unit),
      subtotal: dollars(unit * cantidad)
    }
  };
};

/** Los productos con existencias contadas de los que se piden más unidades de las que quedan */
const shortOfStock = (products, items) =>
  products.flatMap(({ id, nombre, existencias }) => {
    const wanted = sum(items.filter((item) => item.productoId === id), (item) => item.cantidad);
    if (existencias == null || wanted <= existencias) return [];
    const message = existencias === 0 ? `${nombre} está agotado` : `De ${nombre} solo quedan ${existencias}`;
    return [{ field: 'productos', message }];
  });

const quoteProducts = async (items, db) => {
  const products = await bar.findMany([...new Set(items.map((item) => item.productoId))], db);
  const quoted = items.map((item) => quoteProduct(products.find((product) => product.id === item.productoId), item));
  const fields = quoted.flatMap(({ problem }, i) => (problem ? [{ field: `productos[${i}]`, message: problem }] : []));
  fields.push(...shortOfStock(products, items));
  if (fields.length > 0) throw new ApiError(409, 'PRODUCT_UNAVAILABLE', fields[0].message, fields);
  return quoted.map(({ line }) => line);
};

/** `purchase`: { reservaId, productos, puntos } */
const quote = async (userId, { reservaId, productos, puntos }, db) => {
  const settings = await getSettings();
  const tickets = reservaId ? await quoteTickets(userId, reservaId, settings, db) : null;
  const products = await quoteProducts(productos, db);
  const entradas = tickets?.entradas ?? [];
  if (entradas.length + products.length === 0) throw badRequest('La compra está vacía', 'EMPTY_PURCHASE');

  const subtotal = sum(entradas, (ticket) => cents(ticket.precio)) + sum(products, (line) => cents(line.subtotal));
  const totals = totalsInCents(subtotal, settings);

  // 100 puntos = $1: un punto descuenta un centavo del total
  const { puntosActuales } = await points.getBalance(userId, db);
  const maximum = Math.min(puntosActuales, totals.total);
  if (puntos > maximum) {
    throw puntos > puntosActuales
      ? badRequest(`Puntos insuficientes. Tienes ${puntosActuales}`, 'INSUFFICIENT_POINTS')
      : badRequest(`Para esta compra puedes usar hasta ${maximum} puntos`, 'TOO_MANY_POINTS');
  }
  const total = totals.total - puntos;

  return {
    funcion: tickets?.funcion ?? null,
    vence: tickets?.vence ?? null,
    horaServidor: tickets?.horaServidor ?? new Date(),
    entradas,
    productos: products,
    subtotal: dollars(totals.subtotal),
    cargoServicio: dollars(totals.serviceFee),
    impuestos: dollars(totals.taxes),
    totalSinDescuento: dollars(totals.total),
    puntos: {
      disponibles: puntosActuales,
      maximo: maximum,
      valorMaximo: points.pointsValue(maximum),
      usados: puntos,
      descuento: dollars(puntos),
      porGanar: points.pointsFor(dollars(total), settings)
    },
    total: dollars(total),
    pideFacturacion: dollars(total) > BILLING_LIMIT
  };
};

module.exports = { quote, holdExpired, BILLING_LIMIT };
