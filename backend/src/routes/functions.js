// backend/src/routes/functions.js
const express = require('express');
const router = express.Router();
require('../middleware/validadores').validarParametros(router);

// Importar controladores de funciones
const {
  getAllFunctions,
  getFunctionsByMovie,
  getFunctionById,
  createFunction,
  updateFunction,
  deleteFunction,
  getFunctionsByDate
} = require('../controllers/functions/functionController');

// 🆕 IMPORTAR CONTROLADOR DE ASIENTOS (tu versión existente)
const {
  generateSeatsForFunction,
  getSeatsForFunction,
  reserveSeats,
  releaseSeats
} = require('../controllers/functions/seatController');

// Importar middleware
const { authenticateToken } = require('../middleware/auth');
const { requireAdmin } = require('../middleware/admin');
const { campo, esEntero, esDecimal, esFecha, esHora, SALAS, FORMATOS } = require('../middleware/validadores');
const validation = require('../middleware/validation');

const ASIENTOS = 'Los asientos deben estar entre 1 y 100';
const validarNuevaFuncion = [
  campo('peliculaId', (v) => esEntero(v), 'La película no es válida'),
  campo('fecha', esFecha, 'La fecha no es válida'),
  campo('hora', esHora, 'La hora no es válida'),
  campo('sala', (v) => SALAS.includes(v), 'La sala no existe'),
  campo('precio', (v) => esDecimal(v), 'El precio debe ser mayor a 0'),
  campo('formato', (v) => v === undefined || FORMATOS.includes(v), 'El formato no existe'),
  campo('asientosDisponibles', (v) => v === undefined || esEntero(v, 1, 100), ASIENTOS),
  validation
];

// Al editar solo se revisa lo que llega. Una función agotada tiene 0 asientos disponibles
const siLlega = (prueba) => (v) => v === undefined || prueba(v);
const validarCambioDeFuncion = [
  campo('fecha', siLlega(esFecha), 'La fecha no es válida'),
  campo('hora', siLlega(esHora), 'La hora no es válida'),
  campo('sala', siLlega((v) => SALAS.includes(v)), 'La sala no existe'),
  campo('precio', siLlega((v) => esDecimal(v)), 'El precio debe ser mayor a 0'),
  campo('formato', siLlega((v) => FORMATOS.includes(v)), 'El formato no existe'),
  campo('asientosDisponibles', siLlega((v) => esEntero(v, 0, 100)), 'Los asientos deben estar entre 0 y 100'),
  campo('activo', siLlega((v) => typeof v === 'boolean'), 'Activo debe ser verdadero o falso'),
  validation
];

const validarAsientos = [
  campo('seatIds', (v) => Array.isArray(v) && v.length >= 1 && v.length <= 100 && v.every((id) => esEntero(id)), 'Se requiere una lista de asientos'),
  validation
];

// ==================== RUTAS PÚBLICAS ====================

// GET /api/functions - Obtener todas las funciones
router.get('/', getAllFunctions);

// GET /api/functions/movie/:peliculaId - Funciones por película
router.get('/movie/:peliculaId', getFunctionsByMovie);

// GET /api/functions/date/:fecha - Funciones por fecha (YYYY-MM-DD)
router.get('/date/:fecha', getFunctionsByDate);

// GET /api/functions/:funcionId - Obtener función específica
router.get('/:funcionId', getFunctionById);

// 🆕 RUTAS DE ASIENTOS PÚBLICAS
// GET /api/functions/:funcionId/seats - Obtener asientos de una función
router.get('/:funcionId/seats', getSeatsForFunction);

// ==================== RUTAS PROTEGIDAS (ADMIN) ====================

// POST /api/functions - Crear nueva función (solo admin)
router.post('/', authenticateToken, requireAdmin, validarNuevaFuncion, createFunction);

// PUT /api/functions/:funcionId - Actualizar función (solo admin)
router.put('/:funcionId', authenticateToken, requireAdmin, validarCambioDeFuncion, updateFunction);

// DELETE /api/functions/:funcionId - Eliminar función (solo admin)
router.delete('/:funcionId', authenticateToken, requireAdmin, deleteFunction);

// 🆕 RUTAS DE ASIENTOS PROTEGIDAS (ADMIN)
// POST /api/functions/:funcionId/seats/generate - Generar asientos (solo admin)
router.post('/:funcionId/seats/generate', authenticateToken, requireAdmin, generateSeatsForFunction);

// Reserva manual: ninguna pantalla la usa. Los clientes ocupan asientos solo al comprar
// POST /api/functions/:funcionId/seats/reserve - Reservar asientos
router.post('/:funcionId/seats/reserve', authenticateToken, requireAdmin, validarAsientos, reserveSeats);

// POST /api/functions/:funcionId/seats/release - Liberar asientos
router.post('/:funcionId/seats/release', authenticateToken, requireAdmin, validarAsientos, releaseSeats);

module.exports = router;