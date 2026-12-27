const express = require('express');
const router = express.Router();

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
// Tarifas públicas (impuestos, cargo por servicio, multiplicador VIP, puntos por dólar): el cliente las usa para mostrar precios
router.get('/config/tarifas', async (req, res) => {
  try {
    const a = await require('../shared/settings/settings.service').obtenerAjustes();
    res.json({
      success: true,
      data: {
        impuesto_porcentaje: a.impuesto_porcentaje,
        cargo_servicio_porcentaje: a.cargo_servicio_porcentaje,
        precio_vip_multiplicador: a.precio_vip_multiplicador,
        puntos_por_dolar: a.puntos_por_dolar,
        puntos_bienvenida: a.puntos_bienvenida,
        precio_entrada_base: a.precio_entrada_base
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, error: 'No se pudieron leer las tarifas' });
  }
});

router.use('/auth', require('./auth'));

// Rutas de usuarios 
router.use('/users', require('./users'));

// Rutas de películas
router.use('/movies', require('../modules/movies/movies.routes'));

// Rutas de funciones de cine
router.use('/functions', require('../modules/showtimes/showtimes.routes'));

// Rutas de favoritas
router.use('/favorites', require('../modules/favorites/favorites.routes'));

// Rutas de historial
router.use('/history', require('../modules/history/history.routes'));

// Rutas de próximos estrenos
router.use('/coming-soon', require('../modules/coming-soon/coming-soon.routes'));

// Rutas de productos del bar
router.use('/bar', require('../modules/bar/bar.routes'));

// ==================== RUTAS DE ÓRDENES Y PUNTOS ====================
// Rutas de órdenes y checkout
router.use('/orders', require('../modules/orders/orders.routes'));

// Rutas de puntos
router.use('/points', require('../modules/points/points.routes'));

// ==================== RUTAS DE RECOMPENSAS ====================
// Rutas de recompensas y canjes
router.use('/rewards', require('../modules/rewards/rewards.routes'));

// ==================== RUTAS DE ADMINISTRACIÓN ====================
// Rutas de administración
router.use('/admin', require('./admin'));
router.use('/reports', require('./reports'));
router.use('/logs', require('./logs'));

// ==================== RUTA - SISTEMA DE COMENTARIOS ====================
// Rutas de comentarios y feedback
router.use('/comments', require('./comments'));

module.exports = router;