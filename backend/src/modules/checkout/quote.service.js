/**
 * El precio de una compra. Solo se usa lo que dice la base: del cliente llegan qué asientos, qué productos y
 * cuántos puntos, nunca un monto. Todo se suma en centavos
 */
const holds = require('../holds/holds.repository');
const bar = require('../bar/bar.repository');
const points = require('../points/points.service');
const promotions = require('../promotions/promotions.service');
const { nameOf, priceBar, priceTickets } = require('../promotions/promotions.rules');
const { ticketCents, ticketName } = require('../holds/tickets');
const { localDay } = require('../../shared/dates');
const { getSettings, totalsInCents } = require('../../shared/settings/settings.service');
const { ApiError, badRequest, conflict } = require('../../shared/errors');

const cents = (amount) => Math.round(amount * 100);
const dollars = (amount) => amount / 100;
/** Sobre este total (USD) una factura no puede ir a «Consumidor final» */
const BILLING_LIMIT = 50;

const sum = (list, value) => list.reduce((total, item) => total + value(item), 0);

const holdExpired = () => conflict('El tiempo para pagar terminó y tus asientos quedaron libres. Elígelos otra vez', 'HOLD_EXPIRED');

/** Las entradas de la reserva con su mejor precio, siempre que siga vigente y sea de quien compra */
const quoteTickets = async (userId, holdId, active, settings, db) => {
  const hold = await holds.findDetail(holdId, db);
  if (!hold || hold.usuarioId !== userId || !hold.vigente || hold.asientos.length === 0) throw holdExpired();
  if (hold.estado === 'en_pago') throw conflict('Hay un pago en proceso con tus asientos. Espera a que termine', 'PAYMENT_IN_PROGRESS');
  if (!hold.funcion.aLaVenta) throw conflict('Esta función ya no está a la venta', 'SHOWTIME_UNAVAILABLE');

  const fares = hold.asientos.map(({ precioAsiento, tipoEntrada }) => ({
    full: cents(precioAsiento),
    fare: ticketCents(precioAsiento, tipoEntrada, settings)
  }));
  const best = priceTickets(hold.funcion, fares, active, settings);
  return {
    funcion: hold.funcion,
    vence: hold.vence,
    horaServidor: hold.horaServidor,
    entradas: hold.asientos.map(({ precioAsiento, ...seat }, i) => ({
      ...seat,
      tipoNombre: ticketName(seat.tipoEntrada),
      precioNormal: dollars(fares[i].fare),
      precio: dollars(best[i].price)
    })),
    savings: best.map(({ promotion, price }, i) => ({ promotion, saving: fares[i].fare - price }))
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
  const full = cents(size ? size.precio : product.precio);
  const price = size ? full : Math.max(0, full - discount);
  const unit = price + sum(extras, (extra) => cents(extra.precio));
  return {
    // Los extras no entran en las promociones
    bar: { productId: product.id, combo: product.esCombo, category: product.categoria, quantity: cantidad, full, price },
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
      subtotalNormal: dollars(unit * cantidad),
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

/** `context`: cuántas entradas lleva la compra, el día en que se retira y las promociones activas */
const quoteProducts = async (items, context, db) => {
  const products = await bar.findMany([...new Set(items.map((item) => item.productoId))], db);
  const quoted = items.map((item) => quoteProduct(products.find((product) => product.id === item.productoId), item));
  const fields = quoted.flatMap(({ problem }, i) => (problem ? [{ field: `productos[${i}]`, message: problem }] : []));
  fields.push(...shortOfStock(products, items));
  if (fields.length > 0) throw new ApiError(409, 'PRODUCT_UNAVAILABLE', fields[0].message, fields);

  const savings = priceBar(
    quoted.map(({ bar }) => bar),
    context
  );
  return {
    lines: quoted.map(({ line }, i) => ({
      ...line,
      subtotal: dollars(cents(line.subtotalNormal) - sum(savings[i], ({ saving }) => saving))
    })),
    savings: savings.flat()
  };
};

/** Lo que ahorra cada promoción en toda la compra */
const summarize = (savings, settings) => {
  const totals = new Map();
  for (const { promotion, saving } of savings) {
    if (saving > 0) totals.set(promotion, (totals.get(promotion) ?? 0) + saving);
  }
  return [...totals].map(([clave, saving]) => ({ clave, nombre: nameOf(clave, settings), ahorro: dollars(saving) }));
};

/** `purchase`: { reservaId, productos, puntos, retiro }. Sin función ni día de retiro, el bar es para hoy */
const quote = async (userId, { reservaId, productos, puntos, retiro }, db) => {
  const settings = await getSettings();
  const active = await promotions.findActive(db);
  const tickets = reservaId ? await quoteTickets(userId, reservaId, active, settings, db) : null;
  const context = { tickets: tickets?.entradas.length ?? 0, day: tickets?.funcion.fecha ?? retiro ?? localDay(), active };
  const { lines: products, savings } = await quoteProducts(productos, context, db);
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
    promociones: summarize([...(tickets?.savings ?? []), ...savings], settings),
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
