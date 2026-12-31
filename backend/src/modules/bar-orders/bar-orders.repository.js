const { one, many } = require('../../shared/db');
const { DEFAULT_MINUTES } = require('../showtimes/showtimes.repository');

// «2 × Canguil (Grande), 1 × Agua»
const PRODUCTS = `(SELECT string_agg(b.cantidad || ' × ' || COALESCE(pb.nombre, 'Producto no disponible')
                     || COALESCE(' (' || (b.tamano_seleccionado->>'nombre') || ')', ''), ', ' ORDER BY b.id)
                     FROM orden_items_bar b LEFT JOIN productos_bar pb ON pb.id = b.producto_id WHERE b.orden_id = p.orden_id)`;

/** Las imágenes de lo comprado, para reconocerlo de un vistazo */
const IMAGES = `ARRAY(SELECT pb.imagen FROM orden_items_bar b JOIN productos_bar pb ON pb.id = b.producto_id
                      WHERE b.orden_id = p.orden_id AND pb.imagen IS NOT NULL ORDER BY b.id) AS imagenes`;

const COLUMNS = `p.orden_id, p.estado, p.dia, ${PRODUCTS} AS productos, p.preparando_en, p.listo_en, p.entregado_en`;

/** El código de la compra, y si es solo de snacks: su QR lo dice */
const CODE = `o.codigo_entrada AS codigo, NOT EXISTS (SELECT 1 FROM orden_items_peliculas WHERE orden_id = o.id) AS solo_bar`;

/** Los pedidos de una persona: lo pendiente y lo de las últimas semanas */
const findByUser = (userId) =>
  many(
    `SELECT ${COLUMNS}, ${IMAGES}, ${CODE} FROM pedidos_bar p JOIN ordenes o ON o.id = p.orden_id
      WHERE o.usuario_id = $1 AND (p.estado IN ('pagado', 'preparando', 'listo') OR p.dia >= CURRENT_DATE - 30)
      ORDER BY p.estado IN ('pagado', 'preparando', 'listo') DESC, p.dia DESC`,
    [userId]
  );

/** Para el mostrador: lo que hay que atender hoy. Sin datos de la persona: se identifica por el número de compra */
const findForStaff = () =>
  many(
    `SELECT ${COLUMNS} FROM pedidos_bar p JOIN ordenes o ON o.id = p.orden_id
      WHERE o.estado = 'completada'
        AND (p.estado IN ('preparando', 'listo') OR (p.dia = CURRENT_DATE AND p.estado IN ('pagado', 'entregado')))
      ORDER BY array_position(ARRAY['preparando', 'listo', 'pagado', 'entregado']::text[], p.estado),
               COALESCE(p.listo_en, p.preparando_en, p.entregado_en)`
  );

/** Empieza lo de hoy: lo pide quien está frente a la pantalla (`userId`) o el personal al leer una compra (`orderId`) */
const startToday = (userId, orderId, db) =>
  many(
    `UPDATE pedidos_bar p SET estado = 'preparando', preparando_en = now()
       FROM ordenes o
      WHERE o.id = p.orden_id AND ($1::int IS NULL OR o.usuario_id = $1) AND o.estado = 'completada'
        AND p.estado = 'pagado' AND ($2::uuid IS NULL OR p.orden_id = $2)
        -- Pasada la medianoche, la función de anoche puede seguir
        AND (p.dia = CURRENT_DATE OR (p.dia = CURRENT_DATE - 1 AND EXISTS (
          SELECT 1 FROM orden_items_peliculas i
            JOIN funciones_cine f ON f.id = i.funcion_id
            JOIN peliculas m ON m.id = f.pelicula_id
           WHERE i.orden_id = p.orden_id
             AND f.fecha + f.hora + make_interval(mins => COALESCE(m.duracion_minutos, ${DEFAULT_MINUTES})) > LOCALTIMESTAMP)))
     RETURNING p.orden_id`,
    [userId, orderId],
    db
  );

const TIMESTAMPS = { preparando: 'preparando_en', listo: 'listo_en', entregado: 'entregado_en' };

/** Solo cambia si sigue en el estado anterior: dos a la vez no entregan dos veces */
const advance = (orderId, from, to, staffId, db) =>
  one(
    `UPDATE pedidos_bar SET estado = $3::varchar, ${TIMESTAMPS[to]} = now(),
       entregado_por = CASE WHEN $3::varchar = 'entregado' THEN $4::int ELSE entregado_por END
      WHERE orden_id = $1 AND estado = $2 RETURNING orden_id, estado`,
    [orderId, from, to, staffId],
    db
  );

const find = (orderId, db) => one('SELECT estado FROM pedidos_bar WHERE orden_id = $1', [orderId], db);

/** Para el detalle de una compra: cómo va su pedido, para qué día es y con qué se retira */
const findDay = (orderId) =>
  one(`SELECT p.estado, p.dia, ${CODE} FROM pedidos_bar p JOIN ordenes o ON o.id = p.orden_id WHERE p.orden_id = $1`, [orderId]);

const findOrderByCode = (code) => one('SELECT id FROM ordenes WHERE codigo_entrada = $1', [code]);

/** Lo que ve el personal al leer una compra. Sin datos de la persona */
const findScanned = (orderId, db) =>
  one(`SELECT ${COLUMNS}, o.estado AS orden_estado FROM pedidos_bar p JOIN ordenes o ON o.id = p.orden_id WHERE p.orden_id = $1`, [orderId], db);

/**
 * Lo que nadie retiró: al terminar la función, o el día elegido si es solo del bar. Lo que está
 * en preparación se queda: la demora es del cine
 */
const expire = () =>
  many(
    `UPDATE pedidos_bar p SET estado = 'no_retirado', no_retirado_en = now()
      WHERE p.estado IN ('pagado', 'listo')
        -- Lo recién preparado tiene media hora para recogerse
        AND (p.estado = 'pagado' OR p.listo_en IS NULL OR p.listo_en < now() - interval '30 minutes')
        AND EXISTS (SELECT 1 FROM ordenes WHERE id = p.orden_id AND estado = 'completada')
        AND NOT EXISTS (
          SELECT 1 FROM orden_items_peliculas i JOIN funciones_cine f ON f.id = i.funcion_id
           WHERE i.orden_id = p.orden_id AND f.estado = 'cancelada')
        AND CASE
        WHEN EXISTS (SELECT 1 FROM orden_items_peliculas WHERE orden_id = p.orden_id AND funcion_id IS NOT NULL) THEN
          NOT EXISTS (
            SELECT 1 FROM orden_items_peliculas i
              JOIN funciones_cine f ON f.id = i.funcion_id
              JOIN peliculas m ON m.id = f.pelicula_id
             WHERE i.orden_id = p.orden_id
               AND f.fecha + f.hora + make_interval(mins => COALESCE(m.duracion_minutos, ${DEFAULT_MINUTES})) > LOCALTIMESTAMP)
        ELSE p.dia < CURRENT_DATE
      END
     RETURNING p.orden_id`
  );

module.exports = { findByUser, findForStaff, startToday, advance, find, findDay, findOrderByCode, findScanned, expire };
