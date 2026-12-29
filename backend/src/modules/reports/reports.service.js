const reports = require('./reports.repository');

const sum = (rows, key) => rows.reduce((total, row) => total + (row[key] || 0), 0);
const average = (total, count) => (count > 0 ? total / count : 0);
const rounded = (value, decimals) => Number(value.toFixed(decimals));

/** Agrupa las filas por un campo y acumula lo que indique `add` en cada grupo */
const groupBy = (rows, nameOf, empty, add) => {
  const groups = new Map();
  for (const row of rows) {
    const nombre = nameOf(row);
    if (!groups.has(nombre)) groups.set(nombre, { nombre, ...empty });
    add(groups.get(nombre), row);
  }
  return [...groups.values()];
};

const sales = async (from, to) => {
  const days = await reports.salesByDay(from, to);
  return {
    ventasPorDia: days,
    resumen: {
      totalOrdenes: sum(days, 'totalOrdenes'),
      totalIngresos: sum(days, 'ingresosTotal'),
      totalSubtotal: sum(days, 'subtotalTotal'),
      totalImpuestos: sum(days, 'impuestosTotal'),
      promedioTicket: average(sum(days, 'ingresosTotal'), sum(days, 'totalOrdenes'))
    },
    periodo: { desde: from || 'Inicio', hasta: to || 'Hoy', totalDias: days.length }
  };
};

const movies = async (limit = 10) => {
  const [rows, totalPeliculas] = await Promise.all([reports.movieSales(limit), reports.activeMovieCount()]);
  const totalEntradas = sum(rows, 'totalEntradasVendidas');

  const genres = groupBy(
    rows,
    (movie) => movie.genero || 'Sin género',
    { cantidad: 0, entradas: 0, ingresos: 0 },
    (genre, movie) => {
      genre.cantidad++;
      genre.entradas += movie.totalEntradasVendidas;
      genre.ingresos += movie.ingresosGenerados;
    }
  );

  return {
    peliculas: rows,
    estadisticas: {
      totalPeliculas,
      totalEntradas,
      totalIngresos: sum(rows, 'ingresosGenerados'),
      ratingPromedio: average(sum(rows, 'rating'), rows.length),
      // Solo promedian las películas que tienen precio
      precioPromedio: average(sum(rows, 'precioPromedio'), rows.filter((movie) => movie.precioPromedio > 0).length)
    },
    generos: genres
      .map((genre) => ({ ...genre, porcentaje: rounded(average(genre.entradas * 100, totalEntradas), 1) }))
      .sort((a, b) => b.entradas - a.entradas)
  };
};

const bar = async (limit = 15) => {
  const [rows, counts] = await Promise.all([reports.barSales(limit), reports.barProductCounts()]);
  const totalVentas = sum(rows, 'vecesVendido');
  const combos = rows.filter((product) => product.esCombo);
  const singles = rows.filter((product) => !product.esCombo);

  const categories = groupBy(
    rows,
    (product) => product.categoria || 'Sin categoría',
    { productos: 0, ventas: 0, ingresos: 0 },
    (category, product) => {
      category.productos++;
      category.ventas += product.vecesVendido;
      category.ingresos += product.ingresosGenerados;
    }
  );

  return {
    productos: rows,
    estadisticas: {
      totalProductos: counts.total,
      totalVentas,
      totalIngresos: sum(rows, 'ingresosGenerados'),
      cantidadVendida: sum(rows, 'cantidadTotalVendida'),
      precioPromedio: average(sum(rows, 'precioPromedioVenta'), rows.length)
    },
    categorias: categories
      .map((category) => ({
        ...category,
        porcentajeVentas: rounded(average(category.ventas * 100, totalVentas), 1)
      }))
      .sort((a, b) => b.ventas - a.ventas),
    analisisCombos: {
      totalCombos: counts.combos,
      totalIndividuales: counts.total - counts.combos,
      ventasCombos: sum(combos, 'vecesVendido'),
      ventasIndividuales: sum(singles, 'vecesVendido'),
      ingresosCombos: sum(combos, 'ingresosGenerados'),
      ingresosIndividuales: sum(singles, 'ingresosGenerados')
    }
  };
};

const users = async (limit = 20) => {
  const rows = await reports.userSpending(limit);
  const totalUsuarios = rows.length;
  const totalCompras = sum(rows, 'totalCompras');
  const totalGastado = sum(rows, 'totalGastado');

  const categories = groupBy(
    rows,
    (user) => user.categoriaCliente,
    { cantidad: 0, gastoTotal: 0, comprasTotal: 0 },
    (category, user) => {
      category.cantidad++;
      category.gastoTotal += user.totalGastado || 0;
      category.comprasTotal += user.totalCompras || 0;
    }
  );

  return {
    usuarios: rows,
    estadisticas: {
      totalUsuarios,
      totalCompras,
      totalGastado,
      totalPuntos: sum(rows, 'puntosActuales'),
      promedioGasto: average(totalGastado, totalUsuarios),
      promedioCompras: average(totalCompras, totalUsuarios)
    },
    categorias: categories
      .map((category) => ({
        ...category,
        porcentaje: rounded(average(category.cantidad * 100, totalUsuarios), 1),
        gastoPromedio: rounded(average(category.gastoTotal, category.cantidad), 2)
      }))
      .sort((a, b) => b.gastoTotal - a.gastoTotal)
  };
};

const activity = async (limit) => {
  const actividades = await reports.recentActivity(limit);
  return { actividades, total: actividades.length, ultimaActividad: actividades[0]?.fecha ?? null };
};

/** Películas y bar juntos */
const combined = async () => {
  const [peliculas, barReport, income] = await Promise.all([movies(10), bar(10), reports.income()]);
  return {
    timestamp: new Date().toISOString(),
    peliculas,
    bar: barReport,
    resumenCombinado: {
      totalIngresosPeliculas: income.entradas,
      totalIngresosBar: income.bar,
      ingresosTotales: income.total,
      cargosEImpuestos: income.cargosEImpuestos,
      descuentoPuntos: income.descuentoPuntos,
      entradasVendidas: income.entradasVendidas,
      productosVendidos: income.productosVendidos,
      peliculasActivas: peliculas.estadisticas.totalPeliculas,
      productosActivos: barReport.estadisticas.totalProductos
    }
  };
};

const executive = async () => {
  const [ventas, peliculas, barReport, usuarios, actividad, income] = await Promise.all([
    sales(),
    movies(5),
    bar(10),
    users(10),
    activity(10),
    reports.income()
  ]);

  return {
    timestamp: new Date().toISOString(),
    resumenEjecutivo: {
      totalIngresos: income.total,
      totalOrdenes: income.ordenes,
      ticketPromedio: average(income.total, income.ordenes),
      peliculasActivas: peliculas.estadisticas.totalPeliculas,
      productosBar: barReport.estadisticas.totalProductos,
      usuariosActivos: income.usuariosActivos
    },
    ventas,
    peliculas,
    bar: barReport,
    usuarios,
    actividad
  };
};

const percent = (sold, capacity) => rounded(average(sold * 100, capacity), 1);

const occupancy = async (from, to) => {
  const rows = await reports.occupancy(from, to);
  const vendidas = sum(rows, 'vendidas');
  const capacidad = sum(rows, 'capacidad');
  return {
    resumen: {
      funciones: rows.length,
      vendidas,
      capacidad,
      porcentaje: percent(vendidas, capacidad),
      ingresos: rounded(sum(rows, 'ingresos'), 2)
    },
    funciones: rows.map((row) => ({ ...row, porcentaje: percent(row.vendidas, row.capacidad) }))
  };
};

module.exports = { occupancy, sales, movies, bar, users, combined, executive };
