const orders = require('./orders.repository');
const points = require('../points/points.service');
const { calculateTotals, getSettings } = require('../../shared/settings/settings.service');
const { badRequest, conflict } = require('../../shared/errors');

const ticketLine = (item) => {
  if (!item.pelicula || !item.funcion) return { error: 'Datos de película o función faltantes' };
  const { pelicula, funcion } = item;
  return {
    tipo: 'pelicula',
    peliculaId: pelicula.id,
    funcionId: funcion.id,
    cantidad: item.cantidad,
    precioUnitario: item.precio,
    subtotal: item.precio * item.cantidad,
    asientosSeleccionados: (Array.isArray(item.asientosSeleccionados) ? item.asientosSeleccionados : []).filter(
      (seat) => typeof seat === 'string' && /^[A-Z]\d+$/.test(seat)
    ),
    tipoAsiento: item.precio > funcion.precio ? 'vip' : 'estandar',
    detalles: {
      titulo: pelicula.titulo,
      sala: funcion.sala,
      fecha: funcion.fecha,
      hora: funcion.hora,
      formato: funcion.formato
    }
  };
};

const barLine = (item) => {
  const product = item.barProduct || {
    id: item.productoId,
    nombre: item.nombre || 'Producto del bar',
    categoria: item.categoria || 'general',
    precio: item.precio
  };
  const precioUnitario = item.precio || parseFloat(product.precio) || 0;
  const cantidad = item.cantidad || 1;
  return {
    tipo: 'bar',
    productoId: product.id || item.productoId,
    cantidad,
    precioUnitario,
    subtotal: precioUnitario * cantidad,
    tamanoSeleccionado: item.barOptions?.tamano || null,
    extrasSeleccionados: item.barOptions?.extras || [],
    notas: item.barOptions?.notas || null,
    detalles: { nombre: product.nombre, categoria: product.categoria, esCombo: product.esCombo || false }
  };
};

/** Convierte el carrito en las líneas de la orden; si alguna no sirve, rechaza la petición */
const buildLines = (cartItems) => {
  const lines = [];
  const fields = [];
  cartItems.forEach((item, i) => {
    let line;
    if (!['pelicula', 'bar'].includes(item.tipo)) line = { error: 'Tipo inválido' };
    else if (!item.cantidad || item.cantidad <= 0 || item.cantidad > 20)
      line = { error: 'Cantidad debe estar entre 1 y 20' };
    else if (!item.precio || item.precio <= 0) line = { error: 'Precio inválido' };
    else line = item.tipo === 'pelicula' ? ticketLine(item) : barLine(item);

    if (line.error) fields.push({ field: `cartItems[${i}]`, message: line.error });
    else lines.push(line);
  });
  if (fields.length > 0) throw badRequest('Items del carrito inválidos', 'INVALID_CART', fields);
  return lines;
};

const sumTotals = (lines) => calculateTotals(lines.reduce((sum, line) => sum + line.subtotal, 0));

const countUnits = (lines, tipo) =>
  lines.filter((line) => !tipo || line.tipo === tipo).reduce((sum, line) => sum + line.cantidad, 0);

const initialize = async (userId, cartItems) => {
  const lines = buildLines(cartItems);
  const totals = await sumTotals(lines);

  // Sin los puntos la compra sigue adelante: solo no se muestran
  let available = null;
  let toEarn = 0;
  try {
    available = (await points.getBalance(userId)).puntosActuales || 0;
    toEarn = Math.floor(totals.total * (await getSettings()).puntosPorDolar);
  } catch (error) {
    console.error('Error obteniendo puntos del usuario:', error);
  }

  return {
    user: { id: userId, points: available },
    cart: {
      items: lines,
      summary: {
        totalItems: countUnits(lines),
        totalPeliculas: countUnits(lines, 'pelicula'),
        totalProductosBar: countUnits(lines, 'bar')
      }
    },
    totals,
    points: { available, toEarn, value: points.pointsValue(available) },
    paymentMethods: ['tarjeta', 'paypal'],
    policies: {
      serviceFeePercent: 5,
      taxPercent: 8,
      cancellationPolicy: 'Las órdenes pueden cancelarse hasta 2 horas antes de la función'
    }
  };
};

/** Comprueba que las funciones, los asientos y los productos del carrito sigan a la venta */
const checkAvailability = async (cartItems) => {
  const unique = (values) => [...new Set(values.map(String))];
  const showtimeIds = unique(cartItems.filter((i) => i.tipo === 'pelicula').map((i) => i.funcion?.id));
  const productIds = unique(cartItems.filter((i) => i.tipo === 'bar').map((i) => i.productoId ?? i.barProduct?.id));
  const [showtimes, seats, products] = await Promise.all([
    showtimeIds.length ? orders.findActiveShowtimes(showtimeIds) : [],
    showtimeIds.length ? orders.findFreeSeats(showtimeIds) : [],
    productIds.length ? orders.findAvailableProducts(productIds) : []
  ]);

  const capacity = new Map(showtimes.map((s) => [s.id, s.asientosDisponibles]));
  const freeSeats = new Set(seats.map((s) => `${s.funcionId}:${s.asiento}`));
  const onSale = new Set(products.map((p) => p.id));

  // Lo que se va reservando para un item ya no está libre para el siguiente
  const ticketProblem = (item) => {
    const showtimeId = String(item.funcion?.id);
    if (!capacity.has(showtimeId)) return 'La función ya no está disponible';

    const taken = (item.asientosSeleccionados || []).filter((seat) => !freeSeats.delete(`${showtimeId}:${seat}`));
    if (taken.length > 0) return `Asientos no disponibles: ${taken.join(', ')}`;

    const left = capacity.get(showtimeId);
    capacity.set(showtimeId, left - item.cantidad);
    return item.cantidad > left ? 'No quedan asientos suficientes' : null;
  };

  const items = [];
  const errors = [];
  for (const item of cartItems) {
    const isTicket = item.tipo === 'pelicula';
    let problem;
    if (isTicket) problem = ticketProblem(item);
    else if (item.tipo === 'bar')
      problem = onSale.has(String(item.productoId ?? item.barProduct?.id)) ? null : 'Producto no disponible';
    else problem = 'Tipo de item no reconocido';

    items.push({ id: item.id, tipo: item.tipo, disponible: !problem, mensaje: problem || 'Disponible' });
    if (problem) {
      const name = isTicket ? item.pelicula?.titulo : item.barProduct?.nombre;
      errors.push(name ? `${name}: ${problem}` : problem);
    }
  }
  return { available: errors.length === 0, items, errors };
};

const applyPoints = async (userId, puntos, total) => {
  const maximum = Math.floor(total * 100); // $1 = 100 puntos
  if (puntos > maximum) {
    throw badRequest(`Máximo ${maximum} puntos para esta compra (${total.toFixed(2)})`, 'TOO_MANY_POINTS');
  }
  if (!(await points.canUsePoints(userId, puntos))) throw badRequest('Puntos insuficientes', 'INSUFFICIENT_POINTS');

  const descuento = points.pointsValue(puntos);
  return {
    puntosAplicados: puntos,
    descuento,
    totalOriginal: total,
    nuevoTotal: Math.max(0, total - descuento),
    ahorro: descuento
  };
};

/** El pago es simulado: la orden queda completada y suma puntos */
const pay = async (userId, payment) => {
  const lines = buildLines(payment.cartItems);
  const totals = await sumTotals(lines);
  const order = {
    userId,
    ...totals,
    paymentMethod: payment.metodoPago === 'tarjeta' ? 'Tarjeta de Crédito' : 'PayPal',
    status: 'completada',
    email: payment.emailCliente,
    name: payment.nombreCliente,
    phone: payment.telefonoCliente || null,
    paypalTransactionId: payment.paypal?.transactionId || null,
    paypalPayerId: payment.paypal?.payerId || null,
    paypalStatus: payment.paypal?.status || null,
    tickets: lines.filter((line) => line.tipo === 'pelicula'),
    barItems: lines.filter((line) => line.tipo === 'bar')
  };

  const { id, fechaCreacion } = await orders.create(order).catch((error) => {
    throw error.code === '23503' ? conflict('Un item del carrito ya no está disponible', 'ITEM_UNAVAILABLE') : error;
  });

  // La compra ya está hecha: si fallan los puntos, no se anula
  let puntos = null;
  try {
    puntos = await points.rewardPurchase(userId, order.total, {
      orderId: id,
      paymentMethod: payment.metodoPago,
      items: payment.cartItems
    });
  } catch (error) {
    console.error('Error procesando puntos:', error);
  }

  return {
    orderId: id,
    fechaCreacion,
    total: order.total,
    metodoPago: payment.metodoPago,
    estado: 'completada',
    puntos,
    confirmacion: {
      numeroOrden: id,
      email: payment.emailCliente,
      nombre: payment.nombreCliente,
      items: payment.cartItems.length,
      fecha: fechaCreacion
    }
  };
};

module.exports = { initialize, checkAvailability, applyPoints, pay };
