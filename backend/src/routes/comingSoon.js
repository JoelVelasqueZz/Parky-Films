// backend/src/routes/comingSoon.js
const express = require('express');
const router = express.Router();
require('../middleware/validadores').validarParametros(router);
const {
  getAllComingSoon,
  getComingSoonById,
  createComingSoon,
  updateComingSoon,
  deleteComingSoon,
  searchComingSoon,
  getComingSoonByGenero,
  getUpcomingDays,
  getComingSoonStats,
  toggleComingSoonStatus
} = require('../controllers/comingSoon/comingSoonController');

const { authenticateToken } = require('../middleware/auth');
const { requireAdmin } = require('../middleware/admin');
const { campo, esTexto, esFechaHora } = require('../middleware/validadores');
const validation = require('../middleware/validation');

// Largos y tipos de cada columna. Lo obligatorio lo comprueba ComingSoon.validateData
const texto = (nombre, max) => campo(nombre, (v) => esTexto(v, max, 0), `"${nombre}" debe ser un texto de hasta ${max} caracteres`, { opcional: true });
const validarEstreno = [
  texto('titulo', 255), texto('sinopsis', 5000), texto('poster', 500), texto('estudio', 500), texto('genero', 100),
  texto('director', 255), texto('trailer', 255), texto('duracion', 50),
  campo('fecha_estreno', esFechaHora, 'La fecha de estreno no es válida', { opcional: true }),
  campo('fechaEstreno', esFechaHora, 'La fecha de estreno no es válida', { opcional: true }),
  campo('actores', (v) => Array.isArray(v) && v.length <= 50 && v.every((a) => esTexto(a, 255)), 'Los actores deben ser una lista de nombres', { opcional: true }),
  validation
];

// ==================== RUTAS PÚBLICAS ====================

// GET /api/coming-soon/search?q=termino - Buscar próximos estrenos
router.get('/search', searchComingSoon);

// GET /api/coming-soon/stats - Obtener estadísticas
router.get('/stats', getComingSoonStats);

// GET /api/coming-soon/upcoming?days=30 - Obtener próximos N días
router.get('/upcoming', getUpcomingDays);

// GET /api/coming-soon/genero/:genero - Obtener por género
router.get('/genero/:genero', getComingSoonByGenero);

// GET /api/coming-soon - Obtener todos los próximos estrenos
router.get('/', getAllComingSoon);

// GET /api/coming-soon/:id - Obtener próximo estreno por ID
router.get('/:id', getComingSoonById);

// ==================== RUTAS PROTEGIDAS (ADMIN) ====================

// POST /api/coming-soon - Crear nuevo próximo estreno (solo admin)
router.post('/', authenticateToken, requireAdmin, validarEstreno, createComingSoon);

// PUT /api/coming-soon/:id - Actualizar próximo estreno (solo admin)
router.put('/:id', authenticateToken, requireAdmin, validarEstreno, updateComingSoon);

// PATCH /api/coming-soon/:id/status - Cambiar estado (solo admin)
router.patch('/:id/status', authenticateToken, requireAdmin, toggleComingSoonStatus);

// DELETE /api/coming-soon/:id - Eliminar próximo estreno (solo admin)
router.delete('/:id', authenticateToken, requireAdmin, deleteComingSoon);

module.exports = router;