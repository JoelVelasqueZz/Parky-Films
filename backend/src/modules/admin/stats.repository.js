const { one, many } = require('../../shared/db');

// ---------- Panel principal ----------

const movieTotals = () =>
  one(`SELECT COUNT(*) AS total_peliculas, COALESCE(AVG(rating), 0) AS rating_promedio,
              COUNT(DISTINCT genero) AS total_generos
       FROM peliculas WHERE activo = true`);

const userTotals = () =>
  one(`SELECT COUNT(*) AS total_usuarios, COUNT(*) FILTER (WHERE is_active = true) AS usuarios_activos
       FROM usuarios`);

const orderTotals = () =>
  one(`SELECT
         COUNT(*) FILTER (WHERE estado = 'completada') AS completadas,
         COUNT(*) FILTER (WHERE estado = 'pendiente') AS pendientes,
         COUNT(*) FILTER (WHERE estado = 'cancelada') AS canceladas,
         COALESCE(SUM(total) FILTER (WHERE estado = 'completada'), 0) AS ingresos_totales,
         COALESCE(SUM(total) FILTER (WHERE estado = 'completada' AND fecha_creacion >= NOW() - INTERVAL '30 days'), 0)
           AS ingresos_mes,
         COALESCE(AVG(total) FILTER (WHERE estado = 'completada'), 0) AS ticket_promedio
       FROM ordenes`);

const favoriteTotals = () => one('SELECT COUNT(*) AS total_favoritas FROM favoritas');

const topGenres = () =>
  many(`SELECT genero, COUNT(*) AS cantidad,
          ROUND((COUNT(*) * 100.0 / NULLIF((SELECT COUNT(*) FROM peliculas WHERE activo = true), 0)), 1) AS porcentaje
        FROM peliculas
        WHERE activo = true
        GROUP BY genero
        ORDER BY cantidad DESC
        LIMIT 8`);

// La tabla muestra vistas: se ordena por esa misma cifra
const popularMovies = () =>
  many(`SELECT p.titulo, p.genero, p.rating,
          COUNT(*) FILTER (WHERE h.tipo_accion = 'vista') AS vistas,
          COUNT(*) FILTER (WHERE h.tipo_accion = 'comprada') AS compras
        FROM peliculas p
        LEFT JOIN historial h ON p.id = h.pelicula_id
        WHERE p.activo = true
        GROUP BY p.id, p.titulo, p.genero, p.rating
        ORDER BY vistas DESC, compras DESC, p.rating DESC
        LIMIT 5`);

const FIRST_MOVIE_TITLE = `COALESCE((
  SELECT p.titulo
  FROM orden_items_peliculas oip
  JOIN funciones_cine fc ON oip.funcion_id = fc.id
  JOIN peliculas p ON fc.pelicula_id = p.id
  WHERE oip.orden_id = o.id
  LIMIT 1
), 'Película')`;
const HAS_TICKETS = 'EXISTS(SELECT 1 FROM orden_items_peliculas WHERE orden_id = o.id)';
const HAS_BAR = 'EXISTS(SELECT 1 FROM orden_items_bar WHERE orden_id = o.id)';

const recentSales = () =>
  many(`SELECT o.id, o.nombre_cliente AS usuario, o.total, o.estado, o.fecha_creacion AS fecha,
          COALESCE((SELECT SUM(cantidad) FROM orden_items_peliculas WHERE orden_id = o.id), 0)
            + COALESCE((SELECT SUM(cantidad) FROM orden_items_bar WHERE orden_id = o.id), 0) AS articulos,
          CASE
            WHEN ${HAS_TICKETS} AND ${HAS_BAR} THEN ${FIRST_MOVIE_TITLE} || ' y bar'
            WHEN ${HAS_TICKETS} THEN ${FIRST_MOVIE_TITLE}
            WHEN ${HAS_BAR} THEN 'Productos del Bar'
            ELSE 'Compra sin detalles'
          END AS descripcion_compra
        FROM ordenes o
        WHERE o.estado = 'completada'
        ORDER BY o.fecha_creacion DESC
        LIMIT 8`);

const recentActivity = () =>
  many(`SELECT * FROM (
          (SELECT 'orden' AS tipo,
             CONCAT('Nueva orden de $', ROUND(total::numeric, 2), ' - ', nombre_cliente) AS descripcion,
             fecha_creacion AS fecha, 'fas fa-shopping-cart' AS icono, 'primary' AS color
           FROM ordenes WHERE estado = 'completada'
           ORDER BY fecha_creacion DESC LIMIT 5)
          UNION ALL
          (SELECT 'usuario', CONCAT('Nuevo usuario: ', nombre), fecha_registro, 'fas fa-user-plus', 'success'
           FROM usuarios WHERE is_active = true
           ORDER BY fecha_registro DESC LIMIT 3)
          UNION ALL
          (SELECT 'favorita', CONCAT('Nueva favorita: ', p.titulo), f.fecha_agregada, 'fas fa-heart', 'danger'
           FROM favoritas f
           JOIN peliculas p ON f.pelicula_id = p.id
           WHERE p.activo = true
           ORDER BY f.fecha_agregada DESC LIMIT 4)
        ) AS actividad_combinada
        ORDER BY fecha DESC
        LIMIT 12`);

// ---------- Bar ----------

const barTotals = () =>
  one(`SELECT
         COUNT(*) AS total_productos,
         COUNT(*) FILTER (WHERE disponible = true) AS productos_disponibles,
         COUNT(*) FILTER (WHERE es_combo = true) AS total_combos,
         COUNT(DISTINCT categoria) AS total_categorias,
         COALESCE(ROUND(AVG(precio)::numeric, 2), 0) AS precio_promedio,
         COALESCE(MIN(precio), 0) AS precio_minimo,
         COALESCE(MAX(precio), 0) AS precio_maximo,
         COALESCE(SUM(descuento) FILTER (WHERE es_combo = true), 0) AS ahorro_total_combos
       FROM productos_bar
       WHERE disponible = true`);

const barCategories = () =>
  many(`SELECT categoria,
          COUNT(*) AS cantidad,
          COUNT(*) FILTER (WHERE disponible = true) AS disponibles,
          COUNT(*) FILTER (WHERE es_combo = true) AS combos,
          COALESCE(ROUND(AVG(precio)::numeric, 2), 0) AS precio_promedio,
          COALESCE(MIN(precio), 0) AS precio_minimo,
          COALESCE(MAX(precio), 0) AS precio_maximo,
          ROUND((COUNT(*) * 100.0 / NULLIF((SELECT COUNT(*) FROM productos_bar WHERE disponible = true), 0)), 1)
            AS porcentaje
        FROM productos_bar
        WHERE disponible = true
        GROUP BY categoria
        ORDER BY cantidad DESC`);

const barTopProducts = () =>
  many(`SELECT pb.nombre, pb.categoria, pb.precio, pb.es_combo, pb.disponible,
          COUNT(o.id) AS ventas,
          COALESCE(SUM(oib.cantidad) FILTER (WHERE o.id IS NOT NULL), 0) AS unidades,
          COALESCE(SUM(oib.subtotal) FILTER (WHERE o.id IS NOT NULL), 0) AS ingresos
        FROM productos_bar pb
        LEFT JOIN orden_items_bar oib ON pb.id = oib.producto_id
        LEFT JOIN ordenes o ON oib.orden_id = o.id AND o.estado = 'completada'
        WHERE pb.disponible = true
        GROUP BY pb.id, pb.nombre, pb.categoria, pb.precio, pb.es_combo, pb.disponible
        ORDER BY ventas DESC, unidades DESC, ingresos DESC, pb.nombre ASC
        LIMIT 15`);

const barRecentSales = () =>
  many(`SELECT o.nombre_cliente AS cliente, pb.nombre AS producto, pb.categoria, oib.cantidad,
          oib.precio_unitario, oib.subtotal AS total, o.fecha_creacion AS fecha, pb.es_combo, o.metodo_pago
        FROM orden_items_bar oib
        JOIN ordenes o ON oib.orden_id = o.id
        JOIN productos_bar pb ON oib.producto_id = pb.id
        WHERE o.estado = 'completada'
        ORDER BY o.fecha_creacion DESC
        LIMIT 20`);

const barTrends = () =>
  one(`SELECT
         COUNT(*) FILTER (WHERE o.fecha_creacion >= NOW() - INTERVAL '7 days') AS ventas_7_dias,
         COALESCE(SUM(oib.subtotal) FILTER (WHERE o.fecha_creacion >= NOW() - INTERVAL '7 days'), 0) AS ingresos_7_dias,
         COUNT(*) FILTER (WHERE o.fecha_creacion >= NOW() - INTERVAL '30 days') AS ventas_30_dias,
         COALESCE(SUM(oib.subtotal) FILTER (WHERE o.fecha_creacion >= NOW() - INTERVAL '30 days'), 0)
           AS ingresos_30_dias
       FROM orden_items_bar oib
       JOIN ordenes o ON oib.orden_id = o.id
       WHERE o.estado = 'completada'`);

/** El nombre o la categoría con más unidades vendidas. `column` es siempre un valor fijo del código */
const barBestSeller = async (column, groupBy) =>
  (
    await one(`SELECT pb.${column} AS valor
               FROM orden_items_bar oib
               JOIN productos_bar pb ON oib.producto_id = pb.id
               JOIN ordenes o ON oib.orden_id = o.id
               WHERE o.estado = 'completada'
               GROUP BY ${groupBy}
               ORDER BY SUM(oib.cantidad) DESC
               LIMIT 1`)
  )?.valor;

const topBarProduct = () => barBestSeller('nombre', 'pb.id, pb.nombre');
const topBarCategory = () => barBestSeller('categoria', 'pb.categoria');

module.exports = {
  movieTotals,
  userTotals,
  orderTotals,
  favoriteTotals,
  topGenres,
  popularMovies,
  recentSales,
  recentActivity,
  barTotals,
  barCategories,
  barTopProducts,
  barRecentSales,
  barTrends,
  topBarProduct,
  topBarCategory
};
