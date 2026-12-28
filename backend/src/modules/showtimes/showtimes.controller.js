const showtimes = require('./showtimes.repository');
const { createSeats, generateSeats } = require('./seats.service');
const movies = require('../movies/movies.repository');
const { transaction } = require('../../shared/db');
const { getSettings } = require('../../shared/settings/settings.service');
const { asyncHandler } = require('../../shared/middleware/error-handler');
const { ApiError, badRequest, notFound, conflict } = require('../../shared/errors');

const found = (showtime) => {
  if (!showtime) throw notFound('Función no encontrada');
  return showtime;
};

/** Las funciones que ya empezaron solo las pide el panel, con ?incluirPasadas=true */
const listShowtimes = asyncHandler(async (req, res) => {
  const { peliculaId: movieId, fecha: date } = req.params;
  const includeStarted = req.query.incluirPasadas === 'true' && req.user?.role === 'admin';
  res.json({ data: await showtimes.list({ movieId, date, includeStarted }) });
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
  const data = await transaction(async (db) => {
    const current = await showtimes.lock(funcionId, db);
    const { precio, asientosDisponibles } = req.body;
    const hasSeats = (await showtimes.countSeats(funcionId, db)) > 0;
    const resize = hasSeats && asientosDisponibles !== undefined && Number(asientosDisponibles) !== current.asientosLibres;
    if (resize && (await showtimes.hasTakenSeats(funcionId, db))) {
      throw conflict('La función ya tiene entradas vendidas o reservadas: no se puede cambiar la cantidad de asientos', 'SEATS_TAKEN');
    }

    const saved = await showtimes.update(funcionId, req.body, db);
    if (resize) {
      await showtimes.removeSeats(funcionId, db);
      await createSeats(saved, db);
    } else if (hasSeats && precio !== undefined && Number(precio) !== current.precio) {
      await showtimes.repriceSeats(funcionId, precio, (await getSettings()).precioVipMultiplicador, db);
    }
    return saved;
  });
  res.json({ data });
});

const deleteShowtime = asyncHandler(async (req, res) => {
  res.json({ data: found(await showtimes.deactivate(req.params.funcionId)) });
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
  createShowtime,
  updateShowtime,
  deleteShowtime,
  getSeats
};
