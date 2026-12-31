const { one, many } = require('../../shared/db');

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
         'tipoEntrada', oip.tipo_entrada,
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

// Cuándo empieza la función de una orden. Las compras solo del bar no tienen
const START = `(SELECT MIN(f.fecha + f.hora) FROM orden_items_peliculas i JOIN funciones_cine f ON f.id = i.funcion_id WHERE i.orden_id = o.id)`;

// Una función cuenta como próxima hasta que termina; sin la duración, hasta 3 horas después de empezar
const UPCOMING = 'f.fecha + f.hora + make_interval(mins => COALESCE(p.duracion_minutos, 180)) > LOCALTIMESTAMP';

const USED = 'EXISTS (SELECT 1 FROM entrada_usos WHERE orden_id = o.id)';
// El cine movió la función y falta la respuesta
const CHANGED = 'EXISTS (SELECT 1 FROM orden_cambios WHERE orden_id = o.id AND respuesta IS NULL)';

// «Mis compras» separa lo que tiene entradas de lo que tiene productos; una compra con ambos sale en los dos
const KINDS = {
  entradas: 'AND EXISTS (SELECT 1 FROM orden_items_peliculas WHERE orden_id = o.id)',
  bar: 'AND EXISTS (SELECT 1 FROM orden_items_bar WHERE orden_id = o.id)'
};

const findByUser = (userId, { kind, state, limit, offset, minutes }) =>
  many(
    `SELECT o.id, o.total, o.subtotal, o.estado, o.metodo_pago, o.fecha_creacion, o.reembolso_monto, o.reembolso_estado,
          COALESCE((SELECT SUM(cantidad) FROM orden_items_peliculas WHERE orden_id = o.id), 0) AS total_entradas,
          COALESCE((SELECT SUM(cantidad) FROM orden_items_bar WHERE orden_id = o.id), 0) AS total_productos_bar,
          COALESCE(o.estado = 'completada' AND NOT ${USED} AND CASE
            WHEN ${START} IS NULL THEN EXISTS (SELECT 1 FROM pedidos_bar WHERE orden_id = o.id AND estado = 'pagado')
            WHEN ${CHANGED} THEN ${START} > LOCALTIMESTAMP
            ELSE ${START} - make_interval(mins => $4) > LOCALTIMESTAMP
              AND NOT EXISTS (SELECT 1 FROM pedidos_bar WHERE orden_id = o.id AND estado IN ('preparando', 'listo', 'entregado', 'no_retirado')) END, false) AS cancelable,
          o.cancelada_por_cine, o.estado = 'completada' AND ${CHANGED} AS cambio_pendiente,
          show.*, COALESCE(o.estado = 'completada' AND show.proxima, false) AS por_asistir,
          (SELECT string_agg(b.cantidad || ' × ' || COALESCE(pb.nombre, 'Producto no disponible'), ', ' ORDER BY b.id)
             FROM orden_items_bar b LEFT JOIN productos_bar pb ON pb.id = b.producto_id WHERE b.orden_id = o.id) AS productos,
          ARRAY(SELECT pb.imagen FROM orden_items_bar b JOIN productos_bar pb ON pb.id = b.producto_id
                 WHERE b.orden_id = o.id AND pb.imagen IS NOT NULL ORDER BY b.id) AS imagenes
   FROM ordenes o
   LEFT JOIN LATERAL (
     SELECT p.titulo AS pelicula_titulo, p.poster AS pelicula_poster, f.fecha AS funcion_fecha,
            to_char(f.hora, 'HH24:MI') AS funcion_hora, f.sala AS funcion_sala, ${UPCOMING} AS proxima
       FROM orden_items_peliculas i JOIN funciones_cine f ON f.id = i.funcion_id JOIN peliculas p ON p.id = f.pelicula_id
      WHERE i.orden_id = o.id ORDER BY f.fecha, f.hora LIMIT 1
   ) show ON true
   WHERE o.usuario_id = $1 AND ($5::text IS NULL OR o.estado = $5) ${KINDS[kind] ?? ''}
   ORDER BY o.fecha_creacion DESC
   LIMIT $2 OFFSET $3`,
    [userId, limit, offset, minutes, state ?? null]
  );

const countByUser = async (userId, kind, state) =>
  (
    await one(
      `SELECT COUNT(*) AS total FROM ordenes o WHERE o.usuario_id = $1 AND ($2::text IS NULL OR o.estado = $2) ${KINDS[kind] ?? ''}`,
      [userId, state ?? null]
    )
  ).total;

/** Entradas de funciones que no han terminado */
const findUpcomingTickets = (userId) =>
  many(
    `SELECT o.id AS orden_id, o.codigo_entrada, p.titulo AS pelicula_titulo, p.poster AS pelicula_poster,
            f.fecha, to_char(f.hora, 'HH24:MI') AS hora, f.sala, f.formato, f.idioma, (f.fecha + f.hora)::timestamptz AS empieza_en,
            array_agg(a.fila || a.numero ORDER BY a.fila, a.numero) AS asientos,
            EXTRACT(EPOCH FROM f.fecha + f.hora - LOCALTIMESTAMP)::int AS segundos_para_empezar,
            ${CHANGED} AS cambio_pendiente,
            EXISTS (SELECT 1 FROM pedidos_bar WHERE orden_id = o.id AND estado IN ('pagado', 'preparando', 'listo')) AS snacks_por_retirar,
            (SELECT usado_en FROM entrada_usos u WHERE u.orden_id = o.id AND u.funcion_id = f.id) AS usada_en
       FROM ordenes o
       JOIN entradas e ON e.orden_id = o.id AND e.activa
       JOIN asientos a ON a.id = e.asiento_id
       JOIN funciones_cine f ON f.id = e.funcion_id
       JOIN peliculas p ON p.id = f.pelicula_id
      WHERE o.usuario_id = $1 AND o.estado = 'completada' AND o.codigo_entrada IS NOT NULL
        AND ${UPCOMING}
      GROUP BY o.id, f.id, p.id
      ORDER BY f.fecha + f.hora, o.fecha_creacion`,
    [userId]
  );

// ==================== CANCELACIÓN ====================

const findForCancellation = (orderId, minutes, db) =>
  one(
    `SELECT o.id, o.usuario_id, o.estado, o.total, o.subtotal, o.puntos_usados, o.metodo_pago, ${USED} AS usada,
          ${CHANGED} AS cambio_pendiente,
          COALESCE(${START} <= LOCALTIMESTAMP, false) AS empezada,
          EXISTS (SELECT 1 FROM orden_items_peliculas i JOIN funciones_cine f ON f.id = i.funcion_id
                   WHERE i.orden_id = o.id AND f.estado = 'cancelada') AS funcion_cancelada,
          (SELECT estado FROM pedidos_bar WHERE orden_id = o.id) AS bar_estado,
          (SELECT COALESCE(SUM(subtotal), 0) FROM orden_items_bar WHERE orden_id = o.id) AS bar_subtotal,
          (${START} - make_interval(mins => $2))::timestamptz AS limite,
          ${START} - make_interval(mins => $2) <= LOCALTIMESTAMP AS vencido,
          ARRAY(SELECT DISTINCT funcion_id::text FROM orden_items_peliculas WHERE orden_id = o.id AND funcion_id IS NOT NULL) AS funciones,
          (SELECT COALESCE(SUM(puntos), 0) FROM transacciones_puntos
            WHERE usuario_id = o.usuario_id AND tipo = 'ganancia' AND metadata->>'orden_id' = o.id::text) AS puntos_ganados,
          (SELECT paypal_captura_id FROM pagos WHERE orden_id = o.id) AS paypal_captura_id
     FROM ordenes o WHERE o.id = $1`,
    [orderId, minutes],
    db
  );

const lock = (orderId, db) => db.query('SELECT 1 FROM ordenes WHERE id = $1 FOR UPDATE', [orderId]);

/** Las entradas dejan de valer y sus asientos vuelven a la venta */
const freeSeats = (orderId, db) =>
  db.query(
    `WITH anuladas AS (UPDATE entradas SET activa = false WHERE orden_id = $1 AND activa RETURNING asiento_id)
     UPDATE asientos SET esta_ocupado = false WHERE id IN (SELECT asiento_id FROM anuladas)`,
    [orderId]
  );

const markCancelled = (orderId, amount, refundState, byCinema, db) =>
  db.query(
    `UPDATE ordenes SET estado = 'cancelada', fecha_cancelacion = now(), reembolso_monto = $2, reembolso_estado = $3,
       cancelada_por_cine = $4 WHERE id = $1`,
    [orderId, amount, refundState, byCinema]
  );

/** Lo entregado se queda como está. Las existencias vuelven solo si nadie lo había empezado a preparar */
const cancelBarOrder = async (orderId, db) => {
  await db.query(
    `UPDATE productos_bar pb SET existencias = pb.existencias + s.cantidad
       FROM (SELECT producto_id, SUM(cantidad)::int AS cantidad FROM orden_items_bar
              WHERE orden_id = $1 AND EXISTS (SELECT 1 FROM pedidos_bar WHERE orden_id = $1 AND estado = 'pagado')
              GROUP BY producto_id) s
      WHERE pb.id = s.producto_id AND pb.existencias IS NOT NULL`,
    [orderId]
  );
  await db.query(
    `UPDATE pedidos_bar SET estado = 'cancelado', cancelado_en = now() WHERE orden_id = $1 AND estado <> 'entregado'`,
    [orderId]
  );
};

const setRefundState = (orderId, state) => one('UPDATE ordenes SET reembolso_estado = $2 WHERE id = $1 RETURNING id', [orderId, state]);

const findRefundState = async (orderId) =>
  (await one('SELECT reembolso_estado FROM ordenes WHERE id = $1', [orderId])).reembolsoEstado;

/** Reembolsos que PayPal no confirmó. Se espera un minuto para no cruzarse con quien está cancelando */
const findPendingRefunds = () =>
  many(
    `SELECT o.id, o.reembolso_monto, p.paypal_captura_id, p.paypal_orden_id
       FROM ordenes o JOIN pagos p ON p.orden_id = o.id
      WHERE o.reembolso_estado = 'pendiente' AND o.fecha_cancelacion < now() - interval '1 minute' LIMIT 50`
  );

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

module.exports = {
  findById,
  findByUser,
  countByUser,
  findUpcomingTickets,
  findForCancellation,
  lock,
  freeSeats,
  markCancelled,
  cancelBarOrder,
  setRefundState,
  findRefundState,
  findPendingRefunds,
  stats
};
