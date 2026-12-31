/**
 * Quién puede usar cada ruta de la API. Si se agrega una ruta sin declararla aquí, la prueba falla.
 *   publica: cualquiera | sesion: usuario con sesión | dueno: solo su dueño o un administrador | personal: empleados y administradores | admin: administradores
 */
const UUID = '00000000-0000-4000-8000-000000000000';

const RUTAS = {
  publica: [
    'GET /health', 'GET /config/tarifas', 'GET /legal/',
    'POST /auth/register', 'POST /auth/login', 'POST /auth/forgot-password', 'POST /auth/reset-password',
    'GET /auth/validate-reset-token/:token', 'GET /auth/google', 'GET /auth/google/callback',
    'GET /auth/providers', 'POST /auth/oauth/complete', 'POST /auth/google/nonce', 'POST /auth/google/token',
    'GET /movies/', 'GET /movies/search', 'GET /movies/genres', 'GET /movies/:id',
    'GET /functions/', 'GET /functions/catalog', 'GET /functions/movie/:peliculaId', 'GET /functions/date/:fecha', 'GET /functions/:funcionId', 'GET /functions/:funcionId/seats',
    'GET /coming-soon/', 'GET /coming-soon/search', 'GET /coming-soon/:id',
    'GET /bar/', 'GET /bar/categories', 'GET /bar/:id', 'GET /promotions/',
    'GET /comments/suggestions-with-reactions',
    'GET /comments/movie/:pelicula_id/with-reactions', 'GET /comments/:comentario_id/replies',
    'POST /support/'
  ],
  sesion: [
    'GET /auth/verify', 'POST /auth/logout', 'PUT /auth/change-password',
    'GET /movies/recommendations',
    'GET /favorites/', 'GET /favorites/check/:peliculaId', 'POST /favorites/', 'DELETE /favorites/clear', 'DELETE /favorites/:peliculaId',
    'GET /history/', 'GET /history/stats', 'POST /history/', 'DELETE /history/clear',
    'POST /holds/', 'GET /holds/current', 'DELETE /holds/:id',
    'GET /checkout/options', 'POST /checkout/quote', 'POST /checkout/payments', 'GET /checkout/payments/:clave',
    'POST /checkout/payments/:clave/capture', 'POST /checkout/payments/:clave/cancel',
    'GET /orders/', 'GET /orders/stats', 'GET /orders/tickets',
    'GET /bar-orders/mine', 'POST /bar-orders/request',
    'GET /account/', 'GET /account/level', 'PUT /account/', 'PUT /account/preferences', 'PUT /account/billing', 'POST /account/cards',
    'DELETE /account/cards/:id', 'POST /account/acceptances', 'POST /account/delete', 'GET /support/mine',
    'GET /points/', 'GET /points/history', 'GET /points/value/:puntos', 'POST /points/welcome',
    'GET /rewards/', 'GET /rewards/categories', 'GET /rewards/my/redemptions', 'POST /rewards/redeem/:id',
    'GET /comments/user/my-comments-with-reactions', 'POST /comments/', 'POST /comments/:comentario_id/replies', 'POST /comments/:id/reactions'
  ],
  dueno: [
    'PUT /users/:id',
    'GET /orders/:orderId', 'GET /orders/:orderId/cancellation', 'POST /orders/:orderId/cancel', 'POST /orders/:orderId/change-response',
    'PATCH /rewards/use/:codigo',
    'PUT /comments/:id', 'DELETE /comments/:id', 'DELETE /comments/replies/:reply_id'
  ],
  personal: [
    'GET /tickets/today', 'POST /tickets/validate',
    'GET /bar-orders/screen', 'GET /bar-orders/', 'POST /bar-orders/scan', 'PATCH /bar-orders/:ordenId'
  ],
  admin: [
    'GET /users/', 'PATCH /users/:id/status', 'GET /support/', 'PATCH /support/:id',
    'GET /comments/admin', 'PATCH /comments/:id/status',
    'POST /movies/', 'PUT /movies/:id', 'DELETE /movies/:id',
    'GET /functions/price', 'POST /functions/', 'PUT /functions/:funcionId', 'DELETE /functions/:funcionId', 'POST /functions/:funcionId/cancel', 'POST /functions/:funcionId/reschedule',
    'POST /coming-soon/', 'POST /coming-soon/:id/presale', 'PUT /coming-soon/:id', 'DELETE /coming-soon/:id',
    'POST /bar/', 'PUT /bar/:id', 'PATCH /bar/:id/toggle-disponibilidad', 'DELETE /bar/:id',
    'GET /promotions/admin', 'PUT /promotions/:clave',
    'GET /favorites/:userId',
    'GET /history/:userId',
    'POST /rewards/', 'PUT /rewards/:id', 'DELETE /rewards/:id', 'GET /rewards/admin/stats',
    'GET /admin/stats', 'GET /admin/bar-stats', 'GET /admin/system/metrics', 'GET /admin/system/alerts',
    'POST /admin/system/alerts/mark-reviewed', 'GET /admin/system/alerts/summary',
    'GET /admin/system/stats', 'GET /admin/config', 'PUT /admin/config/:clave',
    'GET /reports/ocupacion', 'GET /reports/ventas', 'GET /reports/peliculas', 'GET /reports/bar', 'GET /reports/usuarios', 'GET /reports/combinado', 'GET /reports/ejecutivo',
    'GET /logs/activity', 'GET /logs/orders', 'GET /logs/users', 'GET /logs/errors', 'GET /logs/stats'
  ]
};

// Valores que no existen en la base: aquí solo importa si la ruta deja pasar
const EJEMPLOS = {
  id: '999999', peliculaId: '999999', pelicula_id: '999999', comentario_id: '999999', reply_id: '999999', userId: '999999',
  funcionId: UUID, orderId: UUID, ordenId: UUID, fecha: '2030-01-01', puntos: '10',
  codigo: 'NOEXISTE1', token: 'no-existe', clave: 'no_existe'
};

const partes = (ruta) => {
  const [metodo, plantilla] = ruta.split(' ');
  return [metodo.toLowerCase(), plantilla.replace(/:(\w+)/g, (_, nombre) => EJEMPLOS[nombre])];
};

module.exports = { RUTAS, EJEMPLOS, UUID, partes };
