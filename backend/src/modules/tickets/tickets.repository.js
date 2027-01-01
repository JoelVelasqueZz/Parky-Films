const { one, many } = require('../../shared/db');
const { DEFAULT_MINUTES } = require('../showtimes/showtimes.repository');

/** Desde cuánto antes de la función se puede entrar */
const OPENS_BEFORE = "interval '60 minutes'";
const START = 'f.fecha + f.hora';
const END = `${START} + make_interval(mins => COALESCE(p.duracion_minutos, ${DEFAULT_MINUTES}))`;

const findByCode = (code) =>
  one(
    `SELECT o.id,
            ARRAY(SELECT DISTINCT funcion_id::text FROM orden_items_peliculas WHERE orden_id = o.id AND funcion_id IS NOT NULL) AS funciones,
            NOT EXISTS (SELECT 1 FROM orden_items_peliculas WHERE orden_id = o.id) AS solo_bar
       FROM ordenes o WHERE o.codigo_entrada = $1`,
    [code]
  );

/**
 * Cada función de una compra, con lo que hace falta para decidir si se puede entrar. Sin datos de la persona.
 * `tipos` va en pares: como claves de un objeto, `tercera_edad` saldría en camelCase
 */
const findShows = (orderId, db) =>
  many(
    `SELECT o.estado AS orden_estado, f.id AS funcion_id, f.estado, p.titulo, p.clasificacion,
            f.fecha, to_char(f.hora, 'HH24:MI') AS hora, f.sala, f.formato, f.idioma,
            LOCALTIMESTAMP < ${START} - ${OPENS_BEFORE} AS temprano,
            LOCALTIMESTAMP > ${END} AS terminada,
            (SELECT usado_en FROM entrada_usos u WHERE u.orden_id = o.id AND u.funcion_id = f.id) AS usada_en,
            ARRAY(SELECT a.fila || a.numero FROM entradas e JOIN asientos a ON a.id = e.asiento_id
                   WHERE e.orden_id = o.id AND e.funcion_id = f.id ORDER BY a.fila, a.numero) AS asientos,
            (SELECT jsonb_agg(jsonb_build_array(tipo, cantidad)) FROM (
               SELECT tipo_entrada AS tipo, SUM(cantidad) AS cantidad FROM orden_items_peliculas
                WHERE orden_id = o.id AND funcion_id = f.id GROUP BY tipo_entrada) t) AS tipos
       FROM ordenes o
       JOIN orden_items_peliculas i ON i.orden_id = o.id
       JOIN funciones_cine f ON f.id = i.funcion_id
       JOIN peliculas p ON p.id = f.pelicula_id
      WHERE o.id = $1
      GROUP BY o.id, f.id, p.id
      ORDER BY ${START}`,
    [orderId],
    db
  );

/** La clave de la tabla decide quién llegó primero: la segunda vez no devuelve nada */
const markUsed = (orderId, showtimeId, staffId, db) =>
  one(
    `INSERT INTO entrada_usos (orden_id, funcion_id, empleado_id) VALUES ($1, $2, $3)
     ON CONFLICT (orden_id, funcion_id) DO NOTHING RETURNING usado_en`,
    [orderId, showtimeId, staffId],
    db
  );

/** Las funciones de hoy, y las que sigan abiertas aunque sean de ayer o de mañana */
const findToday = () =>
  many(
    `SELECT f.id, p.titulo AS pelicula_titulo, p.clasificacion, f.fecha, to_char(f.hora, 'HH24:MI') AS hora,
            f.sala, f.formato, f.idioma, f.estado, LOCALTIMESTAMP > ${END} AS terminada,
            (SELECT COUNT(*)::int FROM entradas e JOIN ordenes o ON o.id = e.orden_id
              WHERE e.funcion_id = f.id AND e.activa AND o.estado = 'completada') AS vendidas,
            (SELECT COUNT(*)::int FROM entradas e JOIN entrada_usos u ON u.orden_id = e.orden_id AND u.funcion_id = e.funcion_id
              WHERE e.funcion_id = f.id) AS ingresadas
       FROM funciones_cine f JOIN peliculas p ON p.id = f.pelicula_id
      WHERE f.activo AND (f.fecha = CURRENT_DATE OR
            (${START} - ${OPENS_BEFORE} <= LOCALTIMESTAMP AND ${END} > LOCALTIMESTAMP))
      ORDER BY ${START}, f.sala`
  );

module.exports = { findByCode, findShows, markUsed, findToday };
