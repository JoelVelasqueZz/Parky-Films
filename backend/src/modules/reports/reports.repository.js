const { one, many } = require('../../shared/db');

/** Ventas por día, de los últimos 30 días con ventas o del periodo pedido */
const salesByDay = (from, to) => {
  const ranged = from && to;
  return many(
    `SELECT fecha, total_ordenes, ingresos_total, subtotal_total, impuestos_total, ticket_promedio,
       pagos_paypal, pagos_tarjeta
     FROM vista_reporte_ventas
     ${ranged ? 'WHERE fecha BETWEEN $1 AND $2' : ''}
     ORDER BY fecha DESC
     LIMIT 30`,
    ranged ? [from, to] : []
  );
};

// Todas las películas activas, también las que aún no venden
const movieSales = (limit) =>
  many(
    `SELECT p.id, p.titulo, p.genero, p.rating,
       COALESCE(v.total_entradas_vendidas, 0) AS total_entradas_vendidas,
       COALESCE(v.ingresos_generados, 0) AS ingresos_generados,
       COALESCE(v.usuarios_unicos, 0) AS usuarios_unicos,
       COALESCE(v.precio_promedio, 0) AS precio_promedio,
       CASE
         WHEN COALESCE(v.total_entradas_vendidas, 0) > 100 THEN 'Muy Popular'
         WHEN COALESCE(v.total_entradas_vendidas, 0) > 50 THEN 'Popular'
         WHEN COALESCE(v.total_entradas_vendidas, 0) > 10 THEN 'Moderada'
         ELSE 'Baja'
       END AS popularidad
     FROM peliculas p
     LEFT JOIN vista_peliculas_populares v ON p.id = v.id
     WHERE p.activo = true
     ORDER BY COALESCE(v.total_entradas_vendidas, 0) DESC, p.titulo ASC
     LIMIT $1`,
    [limit]
  );

const activeMovieCount = async () => (await one('SELECT COUNT(*) AS total FROM peliculas WHERE activo = true')).total;

// Todos los productos disponibles, también los que aún no venden
const barSales = (limit) =>
  many(
    `SELECT pb.id, pb.nombre, pb.categoria, pb.precio, pb.es_combo,
       COALESCE(v.veces_vendido, 0) AS veces_vendido,
       COALESCE(v.cantidad_total_vendida, 0) AS cantidad_total_vendida,
       COALESCE(v.ingresos_generados, 0) AS ingresos_generados,
       COALESCE(v.precio_promedio_venta, pb.precio) AS precio_promedio_venta,
       CASE
         WHEN COALESCE(v.veces_vendido, 0) > 50 THEN 'Muy Popular'
         WHEN COALESCE(v.veces_vendido, 0) > 20 THEN 'Popular'
         WHEN COALESCE(v.veces_vendido, 0) > 5 THEN 'Moderado'
         ELSE 'Bajo'
       END AS nivel_popularidad
     FROM productos_bar pb
     LEFT JOIN vista_productos_bar_populares v ON pb.id = v.id
     WHERE pb.disponible = true
     ORDER BY COALESCE(v.veces_vendido, 0) DESC, pb.nombre ASC
     LIMIT $1`,
    [limit]
  );

const barProductCounts = () =>
  one(`SELECT COUNT(*) AS total, COUNT(*) FILTER (WHERE es_combo = true) AS combos
       FROM productos_bar
       WHERE disponible = true`);

const userSpending = (limit) =>
  many(
    `SELECT id, nombre, email, fecha_registro, puntos_actuales, total_favoritas, total_historial,
       total_compras, total_gastado,
       CASE
         WHEN total_gastado > 200 THEN 'VIP'
         WHEN total_gastado > 100 THEN 'Premium'
         WHEN total_gastado > 50 THEN 'Regular'
         ELSE 'Básico'
       END AS categoria_cliente,
       DATE_PART('day', CURRENT_DATE - fecha_registro) AS dias_desde_registro
     FROM vista_estadisticas_usuarios
     ORDER BY total_gastado DESC
     LIMIT $1`,
    [limit]
  );

const recentActivity = (limit) =>
  many(
    `SELECT tipo, descripcion, fecha, icono, color
     FROM vista_actividad_reciente
     ORDER BY fecha DESC
     LIMIT $1`,
    [limit]
  );

/** Todo lo vendido en órdenes completadas. Entradas y bar van sin cargo ni impuestos; el total es lo que se pagó */
const income = () =>
  one(`SELECT
         (SELECT COALESCE(SUM(oip.subtotal), 0)
            FROM orden_items_peliculas oip JOIN ordenes o ON oip.orden_id = o.id
           WHERE o.estado = 'completada') AS entradas,
         (SELECT COALESCE(SUM(oib.subtotal), 0)
            FROM orden_items_bar oib JOIN ordenes o ON oib.orden_id = o.id
           WHERE o.estado = 'completada') AS bar,
         (SELECT COALESCE(SUM(oip.cantidad), 0)
            FROM orden_items_peliculas oip JOIN ordenes o ON oip.orden_id = o.id
           WHERE o.estado = 'completada') AS entradas_vendidas,
         (SELECT COALESCE(SUM(oib.cantidad), 0)
            FROM orden_items_bar oib JOIN ordenes o ON oib.orden_id = o.id
           WHERE o.estado = 'completada') AS productos_vendidos,
         (SELECT COALESCE(SUM(total), 0) FROM ordenes WHERE estado = 'completada') AS total,
         (SELECT COALESCE(SUM(impuestos + cargo_servicio), 0) FROM ordenes WHERE estado = 'completada') AS cargos_e_impuestos,
         (SELECT COALESCE(SUM(descuento_puntos), 0) FROM ordenes WHERE estado = 'completada') AS descuento_puntos,
         (SELECT COUNT(*) FROM ordenes WHERE estado = 'completada') AS ordenes,
         (SELECT COUNT(*) FROM usuarios WHERE is_active = true) AS usuarios_activos`);

/**
 * Cuánto se llenó cada función: entradas de compras completadas sobre las butacas de la sala.
 * Las canceladas y las reembolsadas no cuentan. Sin plano de butacas todavía, la sala es la que ofrece la función
 */
const occupancy = (from, to) =>
  many(
    `SELECT f.id AS funcion_id, p.titulo AS pelicula, f.fecha, f.hora, f.sala,
       COALESCE(
         (SELECT NULLIF(COUNT(*) FILTER (WHERE NOT a.esta_deshabilitado), 0) FROM asientos a WHERE a.funcion_id = f.id),
         f.asientos_disponibles)::int AS capacidad,
       COUNT(o.id)::int AS vendidas,
       COALESCE(SUM(e.precio) FILTER (WHERE o.id IS NOT NULL), 0) AS ingresos
     FROM funciones_cine f
     JOIN peliculas p ON p.id = f.pelicula_id
     LEFT JOIN entradas e ON e.funcion_id = f.id AND e.activa
     LEFT JOIN ordenes o ON o.id = e.orden_id AND o.estado = 'completada'
     WHERE f.activo AND f.estado = 'programada'
       AND f.fecha BETWEEN COALESCE($1::date, CURRENT_DATE - 7) AND COALESCE($2::date, CURRENT_DATE + 7)
     GROUP BY f.id, p.titulo
     ORDER BY f.fecha, f.hora, f.sala
     LIMIT 500`,
    [from || null, to || null]
  );

module.exports = {
  occupancy,
  salesByDay,
  movieSales,
  activeMovieCount,
  barSales,
  barProductCounts,
  userSpending,
  recentActivity,
  income
};
