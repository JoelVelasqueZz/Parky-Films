/** Convierte un pago aprobado en una compra: pedido, entradas, asientos, puntos e historial, todo o nada */
const sales = require('./sales.repository');
const history = require('../history/history.repository');
const points = require('../points/points.service');
const { newCode } = require('../../shared/ticket-code');

const METHOD_NAMES = { tarjeta: 'Tarjeta de prueba', paypal_demo: 'PayPal (simulado)', paypal: 'PayPal', puntos: 'Puntos' };

const methodName = (method, card) => (card ? `${METHOD_NAMES[method]} ${card.marca} ••${card.ultimos4}` : METHOD_NAMES[method]);

/** Entradas con el mismo tipo, asiento y precio van en una sola línea del pedido */
const groupTickets = (tickets) => {
  const groups = new Map();
  for (const ticket of tickets) {
    const key = `${ticket.esVip}|${ticket.tipoEntrada}|${ticket.precio}`;
    const group = groups.get(key) ?? { vip: ticket.esVip, type: ticket.tipoEntrada, price: ticket.precio, seats: [] };
    group.seats.push(ticket.asiento);
    groups.set(key, group);
  }
  return [...groups.values()].map((group) => ({
    ...group,
    subtotal: Math.round(group.price * 100 * group.seats.length) / 100
  }));
};

/** `payment.compra` es el desglose que se guardó al empezar a cobrar: se vende exactamente eso. Devuelve la orden y su código de entrada */
const register = async (payment, capture, db) => {
  const { compra: purchase, usuarioId: userId } = payment;
  // El código es de la compra entera: con él entra el grupo y se retiran los snacks
  const code = newCode();
  const { id } = await sales.insertOrder(
    {
      userId,
      code,
      total: purchase.total,
      subtotal: purchase.subtotal,
      taxes: purchase.impuestos,
      serviceFee: purchase.cargoServicio,
      points: purchase.puntos.usados,
      discount: purchase.puntos.descuento,
      method: methodName(payment.metodo, purchase.tarjetaGuardada),
      promotions: purchase.promociones ?? [],
      billing: purchase.facturacion ?? null,
      email: purchase.cliente.email,
      name: purchase.cliente.nombre,
      phone: purchase.cliente.telefono ?? null,
      paypalCaptureId: capture?.id ?? null,
      paypalPayerId: capture?.payerId ?? null,
      paypalStatus: capture?.status ?? null
    },
    db
  );

  if (purchase.entradas.length > 0) {
    for (const group of groupTickets(purchase.entradas)) await sales.insertTicketGroup(id, purchase.funcion.id, group, db);
    await sales.insertTickets(id, purchase.funcion.id, purchase.entradas, db);
    await history.add(userId, purchase.funcion.peliculaId, 'comprada', db);
  }
  for (const line of purchase.productos) await sales.insertProduct(id, line, db);
  if (purchase.productos.length > 0) await sales.insertBarOrder(id, purchase.funcion?.fecha ?? purchase.retiro ?? null, db);

  // Solo se ganan puntos por lo que se paga con dinero
  await points.rewardPurchase(
    userId,
    purchase.total,
    {
      orderId: id,
      paymentMethod: payment.metodo,
      items: [
        ...(purchase.entradas.length
          ? [{ tipo: 'pelicula', nombre: purchase.funcion.peliculaTitulo, cantidad: purchase.entradas.length }]
          : []),
        ...purchase.productos.map((line) => ({ tipo: 'bar', nombre: line.nombre, cantidad: line.cantidad }))
      ]
    },
    db
  );
  return { orderId: id, code };
};

module.exports = { register };
