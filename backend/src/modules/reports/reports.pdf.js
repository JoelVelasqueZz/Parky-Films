const path = require('path');
const PDFDocument = require('pdfkit');

const LOGO = path.join(__dirname, '../../shared/email/logo.png');
const MARGIN = 50;
const FOOTER_HEIGHT = 40;
const ROW_HEIGHT = 18;

const money = (value) => `$${(Number(value) || 0).toFixed(2)}`;
const integer = (value) => String(parseInt(value) || 0);
const percent = (value) => `${(Number(value) || 0).toFixed(1)}%`;
const text = (value) => String(value || 'N/A');
const day = (value) => new Date(`${value}T00:00:00`).toLocaleDateString('es-ES');

/** Crea el documento, escribe el contenido y el pie de cada página, y lo devuelve como archivo */
const render = (title, period, write) =>
  new Promise((resolve, reject) => {
    // El margen de abajo deja sitio para el pie
    const doc = new PDFDocument({
      margins: { top: MARGIN, bottom: MARGIN + FOOTER_HEIGHT, left: MARGIN, right: MARGIN },
      bufferPages: true
    });
    const chunks = [];
    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
    try {
      addHeader(doc, title, period);
      write(doc);
      addFooters(doc);
      doc.end();
    } catch (error) {
      reject(error);
    }
  });

const addHeader = (doc, title, period) => {
  const width = doc.page.width - MARGIN * 2;
  doc.image(LOGO, MARGIN, MARGIN, { width: 56 });
  doc.fontSize(20).fillColor('#10261d').font('Helvetica-Bold').text('PARKY FILMS', MARGIN, 50, { width, align: 'center' });
  doc.fontSize(14).fillColor('#2d3748').text(title, MARGIN, 78, { width, align: 'center' });
  doc.fontSize(10).fillColor('#718096').font('Helvetica');
  if (period) doc.text(`Período: ${period.desde} - ${period.hasta}`, MARGIN, 100, { width, align: 'center' });
  const now = new Date().toLocaleDateString('es-ES', { year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  doc.text(`Generado el: ${now}`, MARGIN, 116, { width, align: 'center' });
  doc.moveTo(MARGIN, 138).lineTo(doc.page.width - MARGIN, 138).strokeColor('#e2e8f0').stroke();
  doc.y = 155;
};

/** Se escribe al final, cuando ya se sabe cuántas páginas hay */
const addFooters = (doc) => {
  const { count } = doc.bufferedPageRange();
  for (let page = 0; page < count; page++) {
    doc.switchToPage(page);
    // Con el margen puesto, escribir en el pie abriría una página nueva
    doc.page.margins.bottom = 0;
    doc.fontSize(8).fillColor('#718096').font('Helvetica');
    const options = { width: doc.page.width - MARGIN * 2, align: 'center', lineBreak: false };
    doc.text('Parky Films - Sistema de gestión de cine', MARGIN, doc.page.height - 50, options);
    doc.text(`Página ${page + 1} de ${count}`, MARGIN, doc.page.height - 37, options);
  }
};

const bottomOf = (doc) => doc.page.height - doc.page.margins.bottom;

/** Un título nunca queda solo al pie de la página */
const addSection = (doc, title, needed = 80) => {
  if (doc.y + needed > bottomOf(doc)) doc.addPage();
  doc.fontSize(14).fillColor('#2d3748').font('Helvetica-Bold').text(title, MARGIN, doc.y, { underline: true }).moveDown(0.5);
};

const addLines = (doc, title, lines) => {
  addSection(doc, title, 25 + lines.length * 15);
  doc.fontSize(12).fillColor('#2d3748').font('Helvetica');
  lines.forEach((line) => doc.text(line, MARGIN));
  doc.moveDown();
};

/** Tabla con salto de página. Cada columna: [título, ancho, valor de la fila] */
const addTable = (doc, title, columns, rows) => {
  addSection(doc, title);
  if (!rows?.length) {
    doc.fontSize(10).fillColor('#2d3748').font('Helvetica').text('No hay datos disponibles', MARGIN).moveDown();
    return;
  }

  const writeRow = (cells) => {
    const { y } = doc;
    let x = MARGIN;
    cells.forEach((cell, i) => {
      const width = columns[i][1];
      doc.text(cell, x, y, { width: width - 6, height: ROW_HEIGHT - 6, ellipsis: true, lineBreak: false });
      x += width;
    });
    doc.y = y + ROW_HEIGHT;
  };
  const writeTitles = () => {
    doc.fontSize(10).fillColor('#4a5568').font('Helvetica-Bold');
    writeRow(columns.map(([name]) => name));
  };

  writeTitles();
  for (const row of rows) {
    if (doc.y + ROW_HEIGHT > bottomOf(doc)) {
      doc.addPage();
      writeTitles();
    }
    doc.fontSize(9).fillColor('#2d3748').font('Helvetica');
    writeRow(columns.map(([, , value]) => value(row)));
  }
  doc.x = MARGIN;
  doc.moveDown();
};

const SALES = [
  ['Fecha', 80, (row) => day(row.fecha)],
  ['Órdenes', 70, (row) => integer(row.totalOrdenes)],
  ['Ingresos', 90, (row) => money(row.ingresosTotal)],
  ['Subtotal', 90, (row) => money(row.subtotalTotal)],
  ['Impuestos', 90, (row) => money(row.impuestosTotal)],
  ['Ticket prom.', 92, (row) => money(row.ticketPromedio)]
];
const MOVIES = [
  ['Película', 170, (row) => text(row.titulo)],
  ['Género', 90, (row) => text(row.genero)],
  ['Rating', 50, (row) => (Number(row.rating) || 0).toFixed(1)],
  ['Entradas', 60, (row) => integer(row.totalEntradasVendidas)],
  ['Ingresos', 70, (row) => money(row.ingresosGenerados)],
  ['Popularidad', 72, (row) => text(row.popularidad)]
];
const GENRES = [
  ['Género', 140, (row) => text(row.nombre)],
  ['Películas', 90, (row) => integer(row.cantidad)],
  ['Entradas', 90, (row) => integer(row.entradas)],
  ['Ingresos', 100, (row) => money(row.ingresos)],
  ['Porcentaje', 92, (row) => percent(row.porcentaje)]
];
const PRODUCTS = [
  ['Producto', 170, (row) => text(row.nombre)],
  ['Categoría', 90, (row) => text(row.categoria)],
  ['Precio', 60, (row) => money(row.precio)],
  ['Ventas', 55, (row) => integer(row.vecesVendido)],
  ['Unidades', 60, (row) => integer(row.cantidadTotalVendida)],
  ['Ingresos', 77, (row) => money(row.ingresosGenerados)]
];
const CATEGORIES = [
  ['Categoría', 140, (row) => text(row.nombre)],
  ['Productos', 90, (row) => integer(row.productos)],
  ['Ventas', 90, (row) => integer(row.ventas)],
  ['Ingresos', 100, (row) => money(row.ingresos)],
  ['% Ventas', 92, (row) => percent(row.porcentajeVentas)]
];
const USERS = [
  ['Usuario', 125, (row) => text(row.nombre)],
  ['Correo', 160, (row) => text(row.email)],
  ['Compras', 55, (row) => integer(row.totalCompras)],
  ['Gastado', 65, (row) => money(row.totalGastado)],
  ['Puntos', 50, (row) => integer(row.puntosActuales)],
  ['Categoría', 57, (row) => text(row.categoriaCliente)]
];
const CUSTOMERS = [
  ['Categoría', 90, (row) => text(row.nombre)],
  ['Usuarios', 70, (row) => integer(row.cantidad)],
  ['Gasto total', 90, (row) => money(row.gastoTotal)],
  ['Compras', 70, (row) => integer(row.comprasTotal)],
  ['Porcentaje', 90, (row) => percent(row.porcentaje)],
  ['Gasto prom.', 102, (row) => money(row.gastoPromedio)]
];

const generateVentasReportPDF = ({ periodo, resumen = {}, ventasPorDia }) =>
  render('REPORTE DE VENTAS', periodo, (doc) => {
    addLines(doc, 'RESUMEN EJECUTIVO', [
      `Total de Órdenes: ${integer(resumen.totalOrdenes)}`,
      `Ingresos Totales: ${money(resumen.totalIngresos)}`,
      `Subtotal: ${money(resumen.totalSubtotal)}`,
      `Impuestos: ${money(resumen.totalImpuestos)}`,
      `Ticket Promedio: ${money(resumen.promedioTicket)}`
    ]);
    addTable(doc, 'VENTAS POR DÍA', SALES, ventasPorDia);
  });

const generatePeliculasReportPDF = ({ estadisticas: stats = {}, peliculas = [], generos }) =>
  render('REPORTE DE PELÍCULAS POPULARES', null, (doc) => {
    addLines(doc, 'ESTADÍSTICAS GENERALES', [
      `Total de Películas: ${integer(stats.totalPeliculas)}`,
      `Total Entradas Vendidas: ${integer(stats.totalEntradas)}`,
      `Ingresos Generados: ${money(stats.totalIngresos)}`,
      `Rating Promedio: ${(Number(stats.ratingPromedio) || 0).toFixed(1)}/10`,
      `Precio Promedio: ${money(stats.precioPromedio)}`
    ]);
    addTable(doc, 'TOP PELÍCULAS MÁS POPULARES', MOVIES, peliculas.slice(0, 10));
    addTable(doc, 'DISTRIBUCIÓN POR GÉNEROS', GENRES, generos);
  });

const generateBarReportPDF = ({ estadisticas: stats = {}, productos = [], categorias, analisisCombos: combos = {} }) =>
  render('REPORTE DEL BAR', null, (doc) => {
    addLines(doc, 'ESTADÍSTICAS DEL BAR', [
      `Total de Productos: ${integer(stats.totalProductos)}`,
      `Total de Ventas: ${integer(stats.totalVentas)}`,
      `Ingresos Totales: ${money(stats.totalIngresos)}`,
      `Cantidad Vendida: ${integer(stats.cantidadVendida)} unidades`,
      `Precio Promedio: ${money(stats.precioPromedio)}`
    ]);
    addTable(doc, 'PRODUCTOS MÁS VENDIDOS', PRODUCTS, productos.slice(0, 10));
    addTable(doc, 'ANÁLISIS POR CATEGORÍAS', CATEGORIES, categorias);
    addLines(doc, 'ANÁLISIS DE COMBOS E INDIVIDUALES', [
      `Productos Combo: ${integer(combos.totalCombos)}`,
      `Productos Individuales: ${integer(combos.totalIndividuales)}`,
      `Ventas de Combos: ${integer(combos.ventasCombos)}`,
      `Ventas Individuales: ${integer(combos.ventasIndividuales)}`,
      `Ingresos Combos: ${money(combos.ingresosCombos)}`,
      `Ingresos Individuales: ${money(combos.ingresosIndividuales)}`
    ]);
  });

const generateUsuariosReportPDF = ({ estadisticas: stats = {}, usuarios = [], categorias }) =>
  render('REPORTE DE USUARIOS', null, (doc) => {
    addLines(doc, 'ESTADÍSTICAS DE USUARIOS', [
      `Total de Usuarios: ${integer(stats.totalUsuarios)}`,
      `Total de Compras: ${integer(stats.totalCompras)}`,
      `Total Gastado: ${money(stats.totalGastado)}`,
      `Total de Puntos: ${integer(stats.totalPuntos)}`,
      `Gasto Promedio: ${money(stats.promedioGasto)}`,
      `Compras Promedio: ${(Number(stats.promedioCompras) || 0).toFixed(1)}`
    ]);
    addTable(doc, 'TOP USUARIOS POR GASTO', USERS, usuarios.slice(0, 15));
    addTable(doc, 'DISTRIBUCIÓN POR CATEGORÍAS', CUSTOMERS, categorias);
  });

const generateReporteCombinado = ({ resumenCombinado: resumen = {}, peliculas, bar }) =>
  render('REPORTE COMBINADO (CINE + BAR)', null, (doc) => {
    const share = (part) => (resumen.ingresosTotales > 0 ? (part / resumen.ingresosTotales) * 100 : 0);
    const movies = share(resumen.totalIngresosPeliculas);
    const snacks = share(resumen.totalIngresosBar);

    addLines(doc, 'RESUMEN EJECUTIVO COMBINADO', [
      `Ingresos Totales: ${money(resumen.ingresosTotales)}`,
      `Ingresos Películas: ${money(resumen.totalIngresosPeliculas)}`,
      `Ingresos Bar: ${money(resumen.totalIngresosBar)}`,
      `Cargos e Impuestos: ${money(resumen.cargosEImpuestos)}`,
      `Descuentos por Puntos: ${money(resumen.descuentoPuntos)}`,
      `Entradas Vendidas: ${integer(resumen.entradasVendidas)}`,
      `Productos Vendidos: ${integer(resumen.productosVendidos)}`,
      `Películas Activas: ${integer(resumen.peliculasActivas)}`,
      `Productos Activos: ${integer(resumen.productosActivos)}`
    ]);
    addLines(doc, 'ANÁLISIS COMPARATIVO', [
      `• Las películas representan el ${percent(movies)} de los ingresos`,
      `• El bar representa el ${percent(snacks)} de los ingresos`,
      `• Entradas y productos vendidos: ${integer(resumen.entradasVendidas)} y ${integer(resumen.productosVendidos)}`
    ]);
    if (peliculas?.peliculas) addTable(doc, 'TOP 5 PELÍCULAS MÁS POPULARES', MOVIES, peliculas.peliculas.slice(0, 5));
    if (bar?.productos) addTable(doc, 'TOP 5 PRODUCTOS DEL BAR', PRODUCTS, bar.productos.slice(0, 5));
    addLines(doc, 'RECOMENDACIONES ESTRATÉGICAS', [
      `• ${movies > snacks ? 'Enfocar marketing en experiencia cinematográfica' : 'Potenciar ventas del bar con promociones'}`,
      `• ${resumen.entradasVendidas > resumen.productosVendidos ? 'Implementar combos película + snack' : 'Analizar preferencias de consumo'}`,
      '• Evaluar horarios pico para optimizar oferta del bar',
      '• Considerar productos temáticos según géneros populares'
    ]);
  });

const generateReporteEjecutivoPDF = ({ resumenEjecutivo: resumen = {}, ventas, peliculas, bar, usuarios }) =>
  render('REPORTE EJECUTIVO COMPLETO', null, (doc) => {
    addLines(doc, 'RESUMEN EJECUTIVO', [
      `Total de Ingresos: ${money(resumen.totalIngresos)}`,
      `Total de Órdenes: ${integer(resumen.totalOrdenes)}`,
      `Ticket Promedio: ${money(resumen.ticketPromedio)}`,
      `Películas Activas: ${integer(resumen.peliculasActivas)}`,
      `Productos del Bar: ${integer(resumen.productosBar)}`,
      `Usuarios Activos: ${integer(resumen.usuariosActivos)}`
    ]);
    if (ventas?.resumen) {
      addLines(doc, 'ANÁLISIS DE VENTAS', [
        `Órdenes Totales: ${integer(ventas.resumen.totalOrdenes)}`,
        `Ingresos Totales: ${money(ventas.resumen.totalIngresos)}`,
        `Impuestos: ${money(ventas.resumen.totalImpuestos)}`
      ]);
    }
    if (peliculas?.peliculas) addTable(doc, 'PELÍCULAS MÁS POPULARES', MOVIES, peliculas.peliculas.slice(0, 5));
    if (bar?.productos) addTable(doc, 'TOP PRODUCTOS DEL BAR', PRODUCTS, bar.productos.slice(0, 5));
    if (usuarios?.usuarios) addTable(doc, 'TOP USUARIOS', USERS, usuarios.usuarios.slice(0, 5));
  });

module.exports = {
  generateVentasReportPDF,
  generatePeliculasReportPDF,
  generateBarReportPDF,
  generateUsuariosReportPDF,
  generateReporteCombinado,
  generateReporteEjecutivoPDF
};
