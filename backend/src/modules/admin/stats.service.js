const { localDay } = require('../../shared/dates');
const stats = require('./stats.repository');

/** Cifras del panel principal */
const dashboard = async () => {
  const [movies, users, orders, favorites, genres, popular, sales, activity] = await Promise.all([
    stats.movieTotals(),
    stats.userTotals(),
    stats.orderTotals(),
    stats.favoriteTotals(),
    stats.topGenres(),
    stats.popularMovies(),
    stats.recentSales(),
    stats.recentActivity()
  ]);

  return {
    totalPeliculas: movies.totalPeliculas,
    totalUsuarios: users.totalUsuarios,
    usuariosActivos: users.usuariosActivos,
    totalVentas: orders.completadas,
    ingresosMes: orders.ingresosMes,
    ratingPromedio: movies.ratingPromedio,
    totalGeneros: movies.totalGeneros,
    ordenesCompletadas: orders.completadas,
    ordenesPendientes: orders.pendientes,
    ordenesCanceladas: orders.canceladas,
    ingresosTotales: orders.ingresosTotales,
    ticketPromedio: orders.ticketPromedio,
    totalFavoritas: favorites.totalFavoritas,
    generosMasPopulares: genres.map((genre) => ({ ...genre, porcentaje: genre.porcentaje || 0 })),
    peliculasPopulares: popular.map(({ titulo, genero, rating, vistas }) => ({ titulo, genero, rating, vistas })),
    ventasRecientes: sales.map((sale) => ({
      id: sale.id,
      usuario: sale.usuario || 'Usuario Anónimo',
      pelicula: sale.descripcionCompra,
      total: sale.total,
      estado: sale.estado,
      fecha: sale.fecha,
      entradas: sale.articulos || 1
    })),
    actividadReciente: activity
  };
};

/** Cifras del bar */
const bar = async () => {
  const [totals, categories, top, recent, trends, bestProduct, bestCategory] = await Promise.all([
    stats.barTotals(),
    stats.barCategories(),
    stats.barTopProducts(),
    stats.barRecentSales(),
    stats.barTrends(),
    stats.topBarProduct(),
    stats.topBarCategory()
  ]);

  return {
    ...totals,
    productosNoDisponibles: totals.totalProductos - totals.productosDisponibles,
    productosPorCategoria: categories.map((category) => ({ ...category, porcentaje: category.porcentaje || 0 })),
    productosPopularesBar: top.map(({ nombre, categoria, precio, esCombo, disponible, ventas, ingresos }) => ({
      nombre,
      categoria,
      precio,
      esCombo,
      disponible,
      unidadesVendidas: ventas,
      ingresos
    })),
    ventasRecientesBar: recent.map((sale) => ({
      id: `VB${Date.now()}${Math.floor(Math.random() * 1000)}`,
      producto: sale.producto,
      categoria: sale.categoria,
      cantidad: sale.cantidad,
      precioUnitario: sale.precioUnitario,
      total: sale.total,
      fecha: localDay(sale.fecha),
      esCombo: sale.esCombo,
      cliente: sale.cliente || 'Cliente Anónimo',
      metodoPago: sale.metodoPago || 'No especificado'
    })),
    tendenciasBar: {
      ventasUltimos7Dias: trends.ventas7Dias,
      ingresoUltimos7Dias: trends.ingresos7Dias,
      ventasUltimos30Dias: trends.ventas30Dias,
      ingresoUltimos30Dias: trends.ingresos30Dias,
      productoMasVendido: bestProduct || 'N/A',
      categoriaMasPopular: bestCategory || 'N/A',
      promedioVentaDiaria: Math.round(trends.ventas30Dias / 30),
      promedioIngresoDiario: Math.round((trends.ingresos30Dias / 30) * 100) / 100
    }
  };
};

module.exports = { dashboard, bar };
