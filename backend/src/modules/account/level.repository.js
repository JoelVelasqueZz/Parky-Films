/** Visitas al cine y regalos de cumpleaños de una persona */
const { one } = require('../../shared/db');

/**
 * Días distintos, en los últimos 12 meses, con una función ya empezada de una compra pagada.
 * Las canceladas y reembolsadas no cuentan
 */
const visits = async (userId) =>
  (
    await one(
      `SELECT COUNT(DISTINCT f.fecha)::int AS total
         FROM ordenes o
         JOIN orden_items_peliculas i ON i.orden_id = o.id
         JOIN funciones_cine f ON f.id = i.funcion_id
        WHERE o.usuario_id = $1 AND o.estado = 'completada'
          AND f.fecha + f.hora <= LOCALTIMESTAMP AND f.fecha > CURRENT_DATE - INTERVAL '12 months'`,
      [userId]
    )
  ).total;

/** El año del cumpleaños que se festeja hoy (el día o los 6 siguientes), o `undefined`. El 29 de febrero vale */
const birthdayYear = async (userId) =>
  (
    await one(
      `SELECT EXTRACT(YEAR FROM ultimo)::int AS anio
         FROM (SELECT (fecha_nacimiento + make_interval(years => EXTRACT(YEAR FROM age(CURRENT_DATE, fecha_nacimiento))::int))::date AS ultimo
                 FROM usuarios
                WHERE id = $1 AND fecha_nacimiento IS NOT NULL
                  -- Para que no se ponga «hoy» solo para cobrarlo
                  AND fecha_nacimiento_desde <= now() - INTERVAL '30 days') c
        WHERE CURRENT_DATE - ultimo BETWEEN 0 AND 6`,
      [userId]
    )
  )?.anio;

/** Puntos regalados este año, o `null` */
const giftThisYear = async (userId) =>
  (
    await one(
      'SELECT puntos FROM regalos_cumple WHERE usuario_id = $1 AND anio = EXTRACT(YEAR FROM CURRENT_DATE)::int',
      [userId]
    )
  )?.puntos ?? null;

/** Apunta el regalo de ese año. Devuelve `undefined` si ya estaba: la clave impide darlo dos veces */
const saveGift = (userId, year, points, db) =>
  one(
    'INSERT INTO regalos_cumple (usuario_id, anio, puntos) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING RETURNING puntos',
    [userId, year, points],
    db
  );

module.exports = { visits, birthdayYear, giftThisYear, saveGift };
