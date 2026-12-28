const express = require('express');
const router = express.Router();
const { getRates } = require('./shared/settings/settings.controller');

//   RUTA: Health check para monitoreo
router.get('/health', (req, res) => {
  res.json({
    success: true,
    message: 'Parky Films API funcionando correctamente',
    timestamp: new Date().toISOString(),
    version: '1.0.0'
  });
});

// ==================== RUTAS DE MÓDULOS EXISTENTES ====================
// Rutas de autenticación
// Tarifas públicas (impuestos, cargo por servicio, multiplicador VIP, puntos por dólar)
router.get('/config/tarifas', getRates);

router.use('/auth', require('./modules/auth/auth.routes'));

// Rutas de usuarios
router.use('/users', require('./modules/users/users.routes'));

// Rutas de películas
router.use('/movies', require('./modules/movies/movies.routes'));

// Rutas de funciones de cine
router.use('/functions', require('./modules/showtimes/showtimes.routes'));

// Rutas de favoritas
router.use('/favorites', require('./modules/favorites/favorites.routes'));

// Rutas de historial
router.use('/history', require('./modules/history/history.routes'));

// Rutas de próximos estrenos
router.use('/coming-soon', require('./modules/coming-soon/coming-soon.routes'));

// Rutas de productos del bar
router.use('/bar', require('./modules/bar/bar.routes'));

// ==================== RUTAS DE ÓRDENES Y PUNTOS ====================
// Rutas de órdenes y checkout
router.use('/orders', require('./modules/orders/orders.routes'));

// Rutas de puntos
router.use('/points', require('./modules/points/points.routes'));

// ==================== RUTAS DE RECOMPENSAS ====================
// Rutas de recompensas y canjes
router.use('/rewards', require('./modules/rewards/rewards.routes'));

// ==================== RUTAS DE ADMINISTRACIÓN ====================
// Rutas de administración
router.use('/admin', require('./modules/admin/admin.routes'));
router.use('/reports', require('./modules/reports/reports.routes'));
router.use('/logs', require('./modules/admin/logs.routes'));

// ==================== RUTA - SISTEMA DE COMENTARIOS ====================
// Rutas de comentarios y feedback
router.use('/comments', require('./modules/comments/comments.routes'));

module.exports = router;
