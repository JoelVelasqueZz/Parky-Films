/**
 * Quién puede usar cada ruta de la API. Si se agrega una ruta sin declararla aquí, la prueba falla.
 *   publica: cualquiera | sesion: usuario con sesión | dueno: solo su dueño o un administrador | admin: administradores
 */
const UUID = '00000000-0000-4000-8000-000000000000';

const RUTAS = {
  publica: [
    'GET /', 'GET /health', 'GET /config/tarifas',
    'POST /auth/register', 'POST /auth/login', 'POST /auth/forgot-password', 'POST /auth/reset-password',
    'GET /auth/validate-reset-token/:token', 'GET /auth/google', 'GET /auth/google/callback',
    'GET /auth/providers', 'POST /auth/oauth/complete',
    'GET /movies/', 'GET /movies/search', 'GET /movies/genres', 'GET /movies/popular', 'GET /movies/:id', 'GET /movies/:id/stats',
    'GET /functions/', 'GET /functions/movie/:peliculaId', 'GET /functions/date/:fecha', 'GET /functions/:funcionId', 'GET /functions/:funcionId/seats',
    'GET /coming-soon/', 'GET /coming-soon/search', 'GET /coming-soon/stats', 'GET /coming-soon/upcoming', 'GET /coming-soon/genero/:genero', 'GET /coming-soon/:id',
    'GET /bar/', 'GET /bar/search', 'GET /bar/categories', 'GET /bar/combos', 'GET /bar/category/:categoria', 'GET /bar/:id',
    'GET /comments/suggestions', 'GET /comments/suggestions-with-reactions', 'GET /comments/movie/:pelicula_id',
    'GET /comments/movie/:pelicula_id/with-reactions', 'GET /comments/:comentario_id/replies', 'GET /comments/:id/reactions'
  ],
  sesion: [
    'GET /auth/verify', 'POST /auth/logout', 'PUT /auth/change-password',
    'GET /movies/recommendations',
    'GET /favorites/', 'GET /favorites/stats', 'GET /favorites/check/:peliculaId', 'POST /favorites/', 'DELETE /favorites/clear', 'DELETE /favorites/:peliculaId',
    'GET /history/', 'GET /history/stats', 'POST /history/', 'DELETE /history/clear',
    'POST /orders/checkout/initialize', 'POST /orders/checkout/validate', 'POST /orders/checkout/apply-points', 'POST /orders/checkout/process',
    'GET /orders/', 'GET /orders/stats',
    'GET /points/', 'GET /points/stats', 'GET /points/history', 'GET /points/config', 'GET /points/check', 'GET /points/value/:puntos', 'POST /points/welcome', 'POST /points/use',
    'GET /rewards/', 'GET /rewards/categories', 'GET /rewards/:id', 'GET /rewards/check/:points', 'GET /rewards/my/redemptions', 'POST /rewards/redeem/:id',
    'GET /comments/user/my-comments', 'GET /comments/user/my-comments-with-reactions', 'POST /comments/', 'POST /comments/:comentario_id/replies', 'POST /comments/:id/reactions'
  ],
  dueno: [
    'GET /users/:id', 'PUT /users/:id',
    'GET /orders/:orderId', 'POST /orders/:orderId/cancel',
    'GET /rewards/validate/:codigo', 'PATCH /rewards/use/:codigo',
    'GET /comments/:id', 'PUT /comments/:id', 'DELETE /comments/:id', 'DELETE /comments/replies/:reply_id'
  ],
  admin: [
    'GET /users/', 'GET /users/search', 'GET /users/stats', 'PATCH /users/:id/status', 'DELETE /users/:id',
    'POST /movies/', 'PUT /movies/:id', 'DELETE /movies/:id',
    'POST /functions/', 'PUT /functions/:funcionId', 'DELETE /functions/:funcionId',
    'POST /functions/:funcionId/seats/generate', 'POST /functions/:funcionId/seats/reserve', 'POST /functions/:funcionId/seats/release',
    'POST /coming-soon/', 'PUT /coming-soon/:id', 'PATCH /coming-soon/:id/status', 'DELETE /coming-soon/:id',
    'POST /bar/', 'PUT /bar/:id', 'PATCH /bar/:id/toggle-disponibilidad', 'DELETE /bar/:id',
    'GET /favorites/:userId', 'GET /favorites/:userId/check/:peliculaId', 'DELETE /favorites/:userId/clear', 'DELETE /favorites/:userId/:peliculaId',
    'GET /history/admin/stats', 'GET /history/:userId', 'DELETE /history/:userId/clear',
    'POST /orders/', 'POST /orders/purchase', 'PUT /orders/:orderId/status', 'GET /orders/admin/stats', 'PUT /orders/admin/:orderId/status',
    'POST /points/admin/add', 'GET /points/admin/user/:userId', 'GET /points/admin/user/:userId/history',
    'POST /rewards/', 'PUT /rewards/:id', 'DELETE /rewards/:id', 'GET /rewards/admin/stats', 'GET /rewards/admin/redemptions',
    'GET /comments/admin/all', 'PUT /comments/admin/:id/status', 'PUT /comments/admin/:id/featured',
    'GET /admin/stats', 'GET /admin/bar-stats', 'GET /admin/ventas-report', 'GET /admin/system/metrics', 'GET /admin/system/alerts',
    'POST /admin/system/alerts/mark-reviewed', 'GET /admin/system/alerts/summary', 'GET /admin/system/audit', 'POST /admin/system/cleanup',
    'GET /admin/system/stats', 'GET /admin/system/test-triggers', 'GET /admin/config', 'PUT /admin/config/:clave',
    'GET /reports/ventas', 'GET /reports/peliculas', 'GET /reports/bar', 'GET /reports/usuarios', 'GET /reports/actividad', 'GET /reports/combinado', 'GET /reports/ejecutivo',
    'GET /logs/activity', 'GET /logs/orders', 'GET /logs/users', 'GET /logs/errors', 'GET /logs/stats'
  ]
};

// Valores que no existen en la base: aquí solo importa si la ruta deja pasar
const EJEMPLOS = {
  id: '999999', peliculaId: '999999', pelicula_id: '999999', comentario_id: '999999', reply_id: '999999', userId: '999999',
  funcionId: UUID, orderId: UUID, fecha: '2030-01-01', genero: 'Drama', categoria: 'Snacks', puntos: '10', points: '10',
  codigo: 'NOEXISTE1', token: 'no-existe', clave: 'no_existe'
};

const partes = (ruta) => {
  const [metodo, plantilla] = ruta.split(' ');
  return [metodo.toLowerCase(), plantilla.replace(/:(\w+)/g, (_, nombre) => EJEMPLOS[nombre])];
};

module.exports = { RUTAS, EJEMPLOS, UUID, partes };
