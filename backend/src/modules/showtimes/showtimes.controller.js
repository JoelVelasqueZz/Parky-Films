const showtimes = require('./showtimes.repository');
const promotions = require('../promotions/promotions.service');
const service = require('./showtimes.service');
const { generateSeats } = require('./seats.service');
const catalog = require('./catalog');
const { asyncHandler } = require('../../shared/middleware/error-handler');
const { ApiError, notFound, conflict } = require('../../shared/errors');

const found = (showtime) => {
  if (!showtime) throw notFound('Función no encontrada');
  return showtime;
};

/** Las funciones que ya empezaron o se cancelaron solo las pide el panel, con ?incluirPasadas=true */
const listShowtimes = asyncHandler(async (req, res) => {
  const { fecha, formato, idioma, clasificacion, horario } = req.query;
  const includeStarted = req.query.incluirPasadas === 'true' && req.user?.role === 'admin';
  const filters = { fecha: req.params.fecha ?? fecha, formato, idioma, clasificacion, horario };
  res.json({ data: await showtimes.list({ movieId: req.params.peliculaId, includeStarted, ...filters }) });
});

const getShowtimeById = asyncHandler(async (req, res) => {
  const showtime = found(await showtimes.findDetail(req.params.funcionId));
  res.json({ data: { ...showtime, promociones: await promotions.forShowtime(showtime) } });
});

const getCatalog = (req, res) => {
  const { CLASIFICACIONES: clasificaciones, FORMATOS: formatos, IDIOMAS: idiomas } = catalog;
  res.json({ data: { clasificaciones, formatos, idiomas } });
};

const getPrice = asyncHandler(async (req, res) => {
  const { fecha = new Date().toLocaleDateString('en-CA'), formato = '2D' } = req.query;
  res.json({ data: await service.priceFor(fecha, formato) });
});

const createShowtime = asyncHandler(async (req, res) => {
  const { peliculaId, fecha, hora, sala, precio, formato = '2D', idioma = 'doblada', asientosDisponibles = 50 } = req.body;
  const funcion = await service.create({ peliculaId, fecha, hora, sala, precio, formato, idioma, asientosDisponibles });
  // Si los asientos fallan, la función queda creada: se generan al abrir su plano
  const asientos = await generateSeats(funcion.id).catch((error) => {
    console.error('Error al generar asientos:', error);
    return { generados: false };
  });
  res.status(201).json({ data: { funcion, asientos } });
});

const updateShowtime = asyncHandler(async (req, res) => {
  res.json({ data: await service.update(req.params.funcionId, req.body) });
});

const deleteShowtime = asyncHandler(async (req, res) => {
  res.json({ data: await service.remove(req.params.funcionId) });
});

const cancelShowtime = asyncHandler(async (req, res) => {
  res.json({ data: await service.cancel(req.params.funcionId, req.body.motivo) });
});

const rescheduleShowtime = asyncHandler(async (req, res) => {
  res.json({ data: await service.reschedule(req.params.funcionId, req.body, req.user) });
});

const getSeats = asyncHandler(async (req, res) => {
  const { funcionId } = req.params;
  const showtime = found(await showtimes.findActive(funcionId));
  if (showtime.empezada) throw conflict('Esta función ya empezó', 'SHOWTIME_STARTED');

  if ((await showtimes.countSeats(funcionId)) === 0) {
    await generateSeats(funcionId).catch((error) => {
      console.error('Error al generar asientos:', error);
      throw new ApiError(500, 'SEATS_NOT_GENERATED', 'Error al generar asientos para esta función');
    });
  }
  res.json({ data: await showtimes.listSeats(funcionId, req.user?.id) });
});

module.exports = {
  listShowtimes,
  getShowtimeById,
  getCatalog,
  getPrice,
  createShowtime,
  updateShowtime,
  deleteShowtime,
  cancelShowtime,
  rescheduleShowtime,
  getSeats
};
