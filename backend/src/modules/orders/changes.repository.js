/** Lo que el cine cambia después de vender: qué compras toca, qué respondió cada una y qué correos faltan */
const { one, many } = require('../../shared/db');

/** Compras vivas de funciones canceladas que todavía no se han reembolsado */
const findToRefund = (showtimeId = null) =>
  many(
    `SELECT DISTINCT o.id FROM ordenes o
       JOIN orden_items_peliculas i ON i.orden_id = o.id
       JOIN funciones_cine f ON f.id = i.funcion_id
      WHERE f.estado = 'cancelada' AND o.estado IN ('completada', 'pendiente')
        AND ($1::uuid IS NULL OR f.id = $1)`,
    [showtimeId]
  );

/** Un aviso por compra, cambio y tipo: repetir la acción no manda otro correo */
const addNotice = (orderId, type, reference, db) =>
  db.query('INSERT INTO avisos_pendientes (orden_id, tipo, referencia) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING', [
    orderId,
    type,
    reference
  ]);

/** Guarda el cambio y lo anota en cada compra de la función, que queda sin responder */
const addChange = async ({ showtimeId, before, after, reason, adminId }, db) => {
  const { id } = await one(
    `INSERT INTO funcion_cambios
       (funcion_id, fecha_anterior, hora_anterior, sala_anterior, fecha_nueva, hora_nueva, sala_nueva, motivo, admin_id)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id`,
    [showtimeId, before.fecha, before.hora, before.sala, after.fecha, after.hora, after.sala, reason, adminId],
    db
  );
  const orders = await many(
    `INSERT INTO orden_cambios (orden_id, cambio_id)
     SELECT DISTINCT o.id, $2::int FROM ordenes o JOIN orden_items_peliculas i ON i.orden_id = o.id
      WHERE i.funcion_id = $1 AND o.estado = 'completada'
     RETURNING orden_id`,
    [showtimeId, id],
    db
  );
  for (const { ordenId } of orders) await addNotice(ordenId, 'reprogramacion', id, db);
  // Los snacks que no se han empezado a preparar pasan al día nuevo
  await db.query(`UPDATE pedidos_bar SET dia = $2 WHERE orden_id = ANY($1) AND estado = 'pagado'`, [
    orders.map((order) => order.ordenId),
    after.fecha
  ]);
  return orders.length;
};

/**
 * El último cambio de una compra, o null. Sin respuesta, «antes» es el horario que tenía la última vez
 * que se enteró y «despues», el vigente
 */
const findForOrder = async (orderId) => {
  const changes = await many(
    `SELECT c.fecha_anterior, to_char(c.hora_anterior, 'HH24:MI') AS hora_anterior, c.sala_anterior,
            c.fecha_nueva, to_char(c.hora_nueva, 'HH24:MI') AS hora_nueva, c.sala_nueva, c.motivo, x.respuesta
       FROM orden_cambios x JOIN funcion_cambios c ON c.id = x.cambio_id
      WHERE x.orden_id = $1 ORDER BY c.id`,
    [orderId]
  );
  const last = changes.at(-1);
  if (!last) return null;
  const first = last.respuesta ? last : changes.find((change) => !change.respuesta);
  return {
    respuesta: last.respuesta,
    antes: { fecha: first.fechaAnterior, hora: first.horaAnterior, sala: first.salaAnterior },
    despues: { fecha: last.fechaNueva, hora: last.horaNueva, sala: last.salaNueva },
    motivo: last.motivo
  };
};

const answer = (orderId, response, db) =>
  db.query('UPDATE orden_cambios SET respuesta = $2, respondido_en = now() WHERE orden_id = $1 AND respuesta IS NULL', [
    orderId,
    response
  ]);

/** Reserva un aviso para enviarlo: quien llega segundo no lo vuelve a mandar */
const claimNotice = (id) =>
  one('UPDATE avisos_pendientes SET enviado_en = now(), intentos = intentos + 1 WHERE id = $1 AND enviado_en IS NULL RETURNING id', [
    id
  ]);

const releaseNotice = (id) => one('UPDATE avisos_pendientes SET enviado_en = NULL WHERE id = $1 RETURNING id', [id]);

/**
 * Los datos se leen de la compra al enviar: el aviso no guarda ninguno. Uno de hace más de un día ya no sale,
 * ni el comprobante de una compra cancelada
 */
const findPendingNotices = (orderId = null) =>
  many(
    `SELECT a.id, a.tipo, a.orden_id, o.codigo_entrada, o.email_cliente, o.nombre_cliente, o.reembolso_monto, o.puntos_usados,
            p.titulo AS pelicula_titulo, f.fecha, to_char(f.hora, 'HH24:MI') AS hora, f.sala, f.motivo_cancelacion,
            c.fecha_anterior, to_char(c.hora_anterior, 'HH24:MI') AS hora_anterior, c.sala_anterior, c.motivo
       FROM avisos_pendientes a
       JOIN ordenes o ON o.id = a.orden_id
       LEFT JOIN LATERAL (SELECT funcion_id FROM orden_items_peliculas WHERE orden_id = o.id LIMIT 1) i ON true
       LEFT JOIN funciones_cine f ON f.id = i.funcion_id
       LEFT JOIN peliculas p ON p.id = f.pelicula_id
       LEFT JOIN funcion_cambios c ON a.tipo = 'reprogramacion' AND c.id = a.referencia
      WHERE a.enviado_en IS NULL AND a.intentos < 5 AND a.fecha_creacion > now() - interval '1 day'
        AND o.email_cliente IS NOT NULL AND (a.tipo <> 'compra' OR o.estado = 'completada')
        AND ($1::uuid IS NULL OR a.orden_id = $1)
      ORDER BY a.id LIMIT 50`,
    [orderId]
  );

module.exports = { findToRefund, addNotice, addChange, findForOrder, answer, claimNotice, releaseNotice, findPendingNotices };
