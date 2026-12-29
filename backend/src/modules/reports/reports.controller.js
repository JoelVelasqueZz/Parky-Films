const reports = require('./reports.service');
const pdf = require('./reports.pdf');
const { localDay } = require('../../shared/dates');

/** Responde el reporte como datos o, con `?formato=pdf`, como archivo para descargar */
const report = (name, build, toPdf) => async (req, res) => {
  const data = await build(req.query);
  if (req.query.formato !== 'pdf') return res.json({ data });

  const file = await toPdf(data);
  const date = localDay();
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="reporte-${name}-${date}.pdf"`);
  res.send(file);
};

const limit = (query) => parseInt(query.limit) || undefined;

module.exports = {
  async getOccupancy({ query }, res) {
    res.json({ data: await reports.occupancy(query.fechaInicio, query.fechaFin) });
  },
  getSales: report(
    'ventas',
    ({ fechaInicio, fechaFin }) => reports.sales(fechaInicio, fechaFin),
    (data) => pdf.generateVentasReportPDF(data)
  ),
  getMovies: report(
    'peliculas',
    (query) => reports.movies(limit(query)),
    (data) => pdf.generatePeliculasReportPDF(data)
  ),
  getBar: report(
    'bar',
    (query) => reports.bar(limit(query)),
    (data) => pdf.generateBarReportPDF(data)
  ),
  getUsers: report(
    'usuarios',
    (query) => reports.users(limit(query)),
    (data) => pdf.generateUsuariosReportPDF(data)
  ),
  getCombined: report('combinado', reports.combined, (data) => pdf.generateReporteCombinado(data)),
  getExecutive: report('ejecutivo', reports.executive, (data) => pdf.generateReporteEjecutivoPDF(data))
};
