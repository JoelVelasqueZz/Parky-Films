const { one, many, transaction } = require('../../shared/db');

/** Guarda la orden con sus entradas y productos, y ocupa los asientos, todo en una transacción */
const create = (order) =>
  transaction(async (db) => {
    const { id, fechaCreacion } = await one(
      `INSERT INTO ordenes (
       usuario_id, total, subtotal, impuestos, cargo_servicio, metodo_pago, estado,
       email_cliente, nombre_cliente, telefono_cliente, paypal_transaction_id, paypal_payer_id, paypal_status
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
     RETURNING id, fecha_creacion`,
      [
        order.userId,
        order.total,
        order.subtotal,
        order.taxes,
        order.serviceFee,
        order.paymentMethod,
        order.status,
        order.email,
        order.name,
        order.phone,
        order.paypalTransactionId,
        order.paypalPayerId,
        order.paypalStatus
      ],
      db
    );

    for (const item of order.tickets) {
      await db.query(
        `INSERT INTO orden_items_peliculas
         (orden_id, funcion_id, cantidad, precio_unitario, subtotal, asientos_seleccionados, tipo_asiento)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [
          id,
          item.funcionId,
          item.cantidad,
          item.precioUnitario,
          item.subtotal,
          item.asientosSeleccionados,
          item.tipoAsiento
        ]
      );
      await db.query('UPDATE funciones_cine SET asientos_disponibles = asientos_disponibles - $1 WHERE id = $2', [
        item.cantidad,
        item.funcionId
      ]);
      for (const seat of item.asientosSeleccionados) {
        await db.query('UPDATE asientos SET esta_ocupado = true WHERE fila = $1 AND numero = $2 AND funcion_id = $3', [
          seat.charAt(0),
          parseInt(seat.slice(1)),
          item.funcionId
        ]);
      }
    }

    for (const item of order.barItems) {
      await db.query(
        `INSERT INTO orden_items_bar
         (orden_id, producto_id, cantidad, precio_unitario, subtotal, tamano_seleccionado, extras_seleccionados, notas)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [
          id,
          item.productoId,
          item.cantidad,
          item.precioUnitario,
          item.subtotal,
          item.tamanoSeleccionado ? JSON.stringify(item.tamanoSeleccionado) : null,
          item.extrasSeleccionados ? JSON.stringify(item.extrasSeleccionados) : null,
          item.notas
        ]
      );
    }

    return { id, fechaCreacion };
  });

const findById = (orderId) =>
  one(
    `SELECT
     o.*,
     COALESCE(
       json_agg(DISTINCT jsonb_build_object(
         'id', oip.id,
         'funcionId', oip.funcion_id,
         'cantidad', oip.cantidad,
         'precioUnitario', oip.precio_unitario,
         'subtotal', oip.subtotal,
         'asientosSeleccionados', oip.asientos_seleccionados,
         'tipoAsiento', oip.tipo_asiento,
         'peliculaTitulo', COALESCE(p.titulo, 'Película no disponible'),
         'peliculaPoster', p.poster,
         'funcionFecha', fc.fecha,
         'funcionHora', TO_CHAR(fc.hora, 'HH24:MI'),
         'funcionSala', COALESCE(fc.sala, 'Sala no especificada'),
         'funcionPrecio', COALESCE(fc.precio, 0)
       )) FILTER (WHERE oip.id IS NOT NULL),
       '[]'::json
     ) AS items_peliculas,
     COALESCE(
       json_agg(DISTINCT jsonb_build_object(
         'id', oib.id,
         'productoId', oib.producto_id,
         'cantidad', oib.cantidad,
         'precioUnitario', oib.precio_unitario,
         'subtotal', oib.subtotal,
         'tamanoSeleccionado', oib.tamano_seleccionado,
         'extrasSeleccionados', oib.extras_seleccionados,
         'notas', oib.notas,
         'productoNombre', COALESCE(pb.nombre, 'Producto no disponible'),
         'productoCategoria', COALESCE(pb.categoria, 'Sin categoría'),
         'productoImagen', pb.imagen,
         'productoPrecio', COALESCE(pb.precio, 0)
       )) FILTER (WHERE oib.id IS NOT NULL),
       '[]'::json
     ) AS items_bar
   FROM ordenes o
   LEFT JOIN orden_items_peliculas oip ON o.id = oip.orden_id
   LEFT JOIN funciones_cine fc ON oip.funcion_id = fc.id
   LEFT JOIN peliculas p ON fc.pelicula_id = p.id
   LEFT JOIN orden_items_bar oib ON o.id = oib.orden_id
   LEFT JOIN productos_bar pb ON oib.producto_id = pb.id
   WHERE o.id = $1
   GROUP BY o.id`,
    [orderId]
  );

const findByUser = (userId, limit, offset) =>
  many(
    `SELECT o.id, o.total, o.subtotal, o.estado, o.metodo_pago, o.fecha_creacion,
          COALESCE(SUM(oip.cantidad), 0) AS total_entradas,
          COALESCE(SUM(oib.cantidad), 0) AS total_productos_bar
   FROM ordenes o
   LEFT JOIN orden_items_peliculas oip ON o.id = oip.orden_id
   LEFT JOIN orden_items_bar oib ON o.id = oib.orden_id
   WHERE o.usuario_id = $1
   GROUP BY o.id
   ORDER BY o.fecha_creacion DESC
   LIMIT $2 OFFSET $3`,
    [userId, limit, offset]
  );

/** Solo cancela órdenes pendientes. Sin `userId` cancela la de cualquier usuario */
const cancelPending = (orderId, userId) =>
  one(
    `UPDATE ordenes SET estado = 'cancelada', fecha_actualizacion = CURRENT_TIMESTAMP
   WHERE id = $1 AND estado = 'pendiente' AND ($2::int IS NULL OR usuario_id = $2)
   RETURNING id, estado`,
    [orderId, userId]
  );

const findOwner = (orderId) => one('SELECT usuario_id FROM ordenes WHERE id = $1', [orderId]);

/** Sin `userId`, las de todo el cine */
const stats = (userId) =>
  one(
    `SELECT
     COUNT(*) AS total_ordenes,
     COUNT(*) FILTER (WHERE estado = 'completada') AS ordenes_completadas,
     COUNT(*) FILTER (WHERE estado = 'pendiente') AS ordenes_pendientes,
     COUNT(*) FILTER (WHERE estado = 'cancelada') AS ordenes_canceladas,
     COALESCE(SUM(total) FILTER (WHERE estado = 'completada'), 0) AS total_ingresos,
     COALESCE(AVG(total) FILTER (WHERE estado = 'completada'), 0) AS ticket_promedio
   FROM ordenes
   WHERE $1::int IS NULL OR usuario_id = $1`,
    [userId]
  );

// ==================== DISPONIBILIDAD DEL CARRITO ====================

const findActiveShowtimes = (ids) =>
  many(
    'SELECT id::text AS id, asientos_disponibles FROM funciones_cine WHERE id::text = ANY($1) AND activo IS NOT FALSE',
    [ids]
  );

const findFreeSeats = (showtimeIds) =>
  many(
    `SELECT funcion_id::text AS funcion_id, fila || numero AS asiento FROM asientos
   WHERE funcion_id::text = ANY($1) AND esta_ocupado IS NOT TRUE AND esta_deshabilitado IS NOT TRUE`,
    [showtimeIds]
  );

const findAvailableProducts = (ids) =>
  many(
    'SELECT id::text AS id FROM productos_bar WHERE id::text = ANY($1) AND disponible IS NOT FALSE AND eliminado IS NOT TRUE',
    [ids]
  );

module.exports = {
  create,
  findById,
  findByUser,
  cancelPending,
  findOwner,
  stats,
  findActiveShowtimes,
  findFreeSeats,
  findAvailableProducts
};
