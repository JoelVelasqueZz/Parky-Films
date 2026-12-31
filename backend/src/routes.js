const express = require('express');
const router = express.Router();
const { getRates } = require('./shared/settings/settings.controller');

// Para saber si la API responde
router.get('/health', (req, res) => {
  res.json({
    data: {
      message: 'Parky Films API funcionando correctamente',
      timestamp: new Date().toISOString(),
      version: '1.0.0'
    }
  });
});

// Impuestos, cargo por servicio, multiplicador VIP y puntos por dólar
router.get('/config/tarifas', getRates);

// Cuentas
router.use('/auth', require('./modules/auth/auth.routes'));
router.use('/users', require('./modules/users/users.routes'));
router.use('/favorites', require('./modules/favorites/favorites.routes'));
router.use('/history', require('./modules/history/history.routes'));
router.use('/comments', require('./modules/comments/comments.routes'));

// Catálogo
router.use('/movies', require('./modules/movies/movies.routes'));
router.use('/coming-soon', require('./modules/coming-soon/coming-soon.routes'));
router.use('/functions', require('./modules/showtimes/showtimes.routes'));
router.use('/bar', require('./modules/bar/bar.routes'));
router.use('/promotions', require('./modules/promotions/promotions.routes'));

// Compras y puntos
router.use('/holds', require('./modules/holds/holds.routes'));
router.use('/checkout', require('./modules/checkout/checkout.routes'));
router.use('/orders', require('./modules/orders/orders.routes'));
router.use('/points', require('./modules/points/points.routes'));
router.use('/rewards', require('./modules/rewards/rewards.routes'));

// Personal del cine
router.use('/tickets', require('./modules/tickets/tickets.routes'));
router.use('/bar-orders', require('./modules/bar-orders/bar-orders.routes'));
router.use('/account', require('./modules/account/account.routes'));
router.use('/support', require('./modules/support/support.routes'));

// Privacidad y términos
router.use('/legal', require('./modules/legal/legal.routes'));

// Administración
router.use('/admin', require('./modules/admin/admin.routes'));
router.use('/logs', require('./modules/admin/logs.routes'));
router.use('/reports', require('./modules/reports/reports.routes'));

module.exports = router;
