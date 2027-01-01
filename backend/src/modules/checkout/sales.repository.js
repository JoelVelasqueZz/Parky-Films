/** Guarda una venta ya cobrada. Todo se llama dentro de la transacción de quien vende */
const { one } = require('../../shared/db');

const insertOrder = (order, db) =>
  one(
    `INSERT INTO ordenes (
       usuario_id, total, subtotal, impuestos, cargo_servicio, puntos_usados, descuento_puntos, metodo_pago, estado,
       email_cliente, nombre_cliente, telefono_cliente, paypal_transaction_id, paypal_payer_id, paypal_status,
       codigo_entrada, facturacion, promociones
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'completada', $9, $10, $11, $12, $13, $14, $15, $16, $17)
     RETURNING id, fecha_creacion`,
    [
      order.userId,
      order.total,
      order.subtotal,
      order.taxes,
      order.serviceFee,
      order.points,
      order.discount,
      order.method,
      order.email,
      order.name,
      order.phone,
      order.paypalCaptureId,
      order.paypalPayerId,
      order.paypalStatus,
      order.code,
      order.billing && JSON.stringify(order.billing),
      JSON.stringify(order.promotions)
    ],
    db
  );

const insertTicketGroup = (orderId, showtimeId, group, db) =>
  db.query(
    `INSERT INTO orden_items_peliculas
       (orden_id, funcion_id, cantidad, precio_unitario, subtotal, asientos_seleccionados, tipo_asiento, tipo_entrada)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [orderId, showtimeId, group.seats.length, group.price, group.subtotal, group.seats, group.vip ? 'vip' : 'estandar', group.type]
  );

/** Una entrada por asiento. El índice único de la tabla impide vender el mismo asiento dos veces */
const insertTickets = async (orderId, showtimeId, tickets, db) => {
  await db.query(
    `INSERT INTO entradas (orden_id, funcion_id, asiento_id, tipo_entrada, precio)
     SELECT $1, $2, t.id, t.tipo, t.precio FROM jsonb_to_recordset($3) AS t(id int, tipo text, precio numeric)`,
    [
      orderId,
      showtimeId,
      JSON.stringify(tickets.map((ticket) => ({ id: ticket.asientoId, tipo: ticket.tipoEntrada, precio: ticket.precio })))
    ]
  );
  await db.query('UPDATE asientos SET esta_ocupado = true WHERE id = ANY($1)', [tickets.map((ticket) => ticket.asientoId)]);
};

const insertProduct = (orderId, line, db) =>
  db.query(
    `INSERT INTO orden_items_bar
       (orden_id, producto_id, cantidad, precio_unitario, subtotal, tamano_seleccionado, extras_seleccionados, notas)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [
      orderId,
      line.productoId,
      line.cantidad,
      line.precioUnitario,
      line.subtotal,
      line.tamano ? JSON.stringify(line.tamano) : null,
      JSON.stringify(line.extras),
      line.notas
    ]
  );

/** Lo del bar se prepara cuando la persona llega: nace «pagado» para el día que toca */
const insertBarOrder = (orderId, day, db) =>
  db.query('INSERT INTO pedidos_bar (orden_id, dia) VALUES ($1, COALESCE($2::date, CURRENT_DATE))', [orderId, day]);

module.exports = { insertOrder, insertTicketGroup, insertTickets, insertProduct, insertBarOrder };
