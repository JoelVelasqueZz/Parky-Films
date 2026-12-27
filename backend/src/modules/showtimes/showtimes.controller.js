const showtimes = require('./showtimes.repository');
const { generateSeats } = require('./seats.service');
const movies = require('../movies/movies.repository');
const { asyncHandler } = require('../../shared/middleware/error-handler');
const { ApiError, badRequest, notFound, conflict } = require('../../shared/errors');

const found = (showtime) => {
  if (!showtime) throw notFound('Función no encontrada');
  return showtime;
};

const getAllShowtimes = asyncHandler(async (req, res) => {
  res.json({ data: await showtimes.listActive() });
});

const getShowtimesByMovie = asyncHandler(async (req, res) => {
  res.json({ data: await showtimes.listUpcomingByMovie(req.params.peliculaId) });
});

const getShowtimesByDate = asyncHandler(async (req, res) => {
  res.json({ data: await showtimes.listByDate(req.params.fecha) });
});

const getShowtimeById = asyncHandler(async (req, res) => {
  res.json({ data: found(await showtimes.findDetail(req.params.funcionId)) });
});

const createShowtime = asyncHandler(async (req, res) => {
  const { peliculaId, fecha, hora, sala, precio, formato = '2D', asientosDisponibles = 50 } = req.body;

  if (!(await movies.findById(peliculaId))) throw notFound('Película no encontrada');
  if (await showtimes.isPast(fecha, hora)) throw badRequest('La función debe programarse en una fecha y hora futuras');
  if (await showtimes.findConflict(sala, fecha, hora)) {
    throw conflict('Ya existe una función programada en esa sala, fecha y hora');
  }

  const funcion = await showtimes.create({ peliculaId, fecha, hora, sala, precio, formato, asientosDisponibles });
  // Si los asientos fallan, la función queda creada: se generan al abrir su plano
  const asientos = await generateSeats(funcion.id).catch((error) => {
    console.error('Error al generar asientos:', error);
    return { generados: false };
  });
  res.status(201).json({ data: { funcion, asientos } });
});

const updateShowtime = asyncHandler(async (req, res) => {
  const { funcionId } = req.params;
  const final = found(await showtimes.previewChange(funcionId, req.body));

  if (final.cambiaHorario && final.pasada) throw badRequest('La función debe moverse a una fecha y hora futuras');
  if ((req.body.activo ?? final.activo) && (await showtimes.findConflict(final.sala, final.fecha, final.hora, funcionId))) {
    throw conflict('Ya existe otra función en esa sala, fecha y hora');
  }
  if (!showtimes.FIELDS.some((field) => req.body[field] !== undefined)) {
    throw badRequest('No se proporcionaron campos para actualizar');
  }
  res.json({ data: await showtimes.update(funcionId, req.body) });
});

const deleteShowtime = asyncHandler(async (req, res) => {
  res.json({ data: found(await showtimes.deactivate(req.params.funcionId)) });
});

const getSeats = asyncHandler(async (req, res) => {
  const { funcionId } = req.params;
  found(await showtimes.findActive(funcionId));

  if ((await showtimes.countSeats(funcionId)) === 0) {
    await generateSeats(funcionId).catch((error) => {
      console.error('Error al generar asientos:', error);
      throw new ApiError(500, 'SEATS_NOT_GENERATED', 'Error al generar asientos para esta función');
    });
  }
  res.json({ data: await showtimes.listSeats(funcionId) });
});

module.exports = {
  getAllShowtimes,
  getShowtimesByMovie,
  getShowtimesByDate,
  getShowtimeById,
  createShowtime,
  updateShowtime,
  deleteShowtime,
  getSeats
};
