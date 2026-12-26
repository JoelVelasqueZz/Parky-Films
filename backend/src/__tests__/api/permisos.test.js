/**
 * Quién puede usar cada ruta de la API. Si se agrega una ruta sin declararla aquí, la prueba falla.
 *   publica: cualquiera | sesion: usuario con sesión | dueno: solo su dueño o un administrador | admin: administradores
 */
const { crearEntorno } = require('./entorno');

const UUID = '00000000-0000-4000-8000-000000000000';

const RUTAS = {
  publica: [
    'GET /', 'GET /health', 'GET /config/tarifas',
    'POST /auth/register', 'POST /auth/login', 'POST /auth/forgot-password', 'POST /auth/reset-password',
    'GET /auth/validate-reset-token/:token', 'GET /auth/google', 'GET /auth/google/callback',
    'GET /movies/', 'GET /movies/search', 'GET /movies/genres', 'GET /movies/popular', 'GET /movies/:id', 'GET /movies/:id/stats',
    'GET /functions/', 'GET /functions/movie/:peliculaId', 'GET /functions/date/:fecha', 'GET /functions/:funcionId', 'GET /functions/:funcionId/seats',
    'GET /coming-soon/', 'GET /coming-soon/search', 'GET /coming-soon/stats', 'GET /coming-soon/upcoming', 'GET /coming-soon/genero/:genero', 'GET /coming-soon/:id',
    'GET /bar/', 'GET /bar/search', 'GET /bar/categories', 'GET /bar/combos', 'GET /bar/category/:categoria', 'GET /bar/:id',
    'GET /comments/suggestions', 'GET /comments/suggestions-with-reactions', 'GET /comments/movie/:pelicula_id',
    'GET /comments/movie/:pelicula_id/with-reactions', 'GET /comments/:comentario_id/replies', 'GET /comments/:id/reactions'
  ],
  sesion: [
    'GET /auth/verify', 'POST /auth/refresh', 'POST /auth/logout', 'PUT /auth/change-password',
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

// Recorre los routers de Express y devuelve 'MÉTODO /ruta' de cada una
function rutasRegistradas(pila, prefijo = '') {
  return pila.flatMap((capa) => {
    if (capa.route) return Object.keys(capa.route.methods).map((m) => `${m.toUpperCase()} ${prefijo}${capa.route.path}`);
    if (capa.name !== 'router') return [];
    const base = capa.regexp.source.replace('^', '').replace('\\/?(?=\\/|$)', '').replace(/\\\//g, '/');
    return rutasRegistradas(capa.handle.stack, prefijo + base);
  });
}

describe('Permisos de la API', () => {
  let e;
  beforeAll(async () => { e = await crearEntorno(); });
  afterAll(() => e.cerrar());

  test('todas las rutas están declaradas en esta lista', () => {
    const registradas = rutasRegistradas(e.app._router.stack).map((r) => r.replace(' /api', ' '));
    expect(registradas.sort()).toEqual(Object.values(RUTAS).flat().sort());
  });

  test.each(RUTAS.publica)('%s: abierta a cualquiera', async (ruta) => {
    const res = await e.pedir(...partes(ruta));
    expect([401, 403]).not.toContain(res.status);
  });

  test.each([...RUTAS.sesion, ...RUTAS.dueno, ...RUTAS.admin])('%s: sin sesión responde 401', async (ruta) => {
    const res = await e.pedir(...partes(ruta));
    expect(res.status).toBe(401);
  });

  test.each(RUTAS.sesion)('%s: un cliente puede usarla', async (ruta) => {
    const [metodo, url] = partes(ruta);
    const res = await e.pedir(metodo, url, 'cliente');
    expect([401, 403]).not.toContain(res.status);
  });

  test.each(RUTAS.admin)('%s: solo administradores', async (ruta) => {
    const [metodo, url] = partes(ruta);
    expect((await e.pedir(metodo, url, 'cliente')).status).toBe(403);
    expect([401, 403]).not.toContain((await e.pedir(metodo, url, 'admin')).status);
  });

  describe('Datos de otra persona', () => {
    test('perfil: ni verlo ni cambiarlo', async () => {
      const url = `/users/${e.usuarios.cliente.id}`;
      expect((await e.pedir('get', url, 'otro')).status).toBe(403);
      expect((await e.pedir('put', url, 'otro', { nombre: 'Cambiado' })).status).toBe(403);
      expect((await e.pedir('get', url, 'cliente')).status).toBe(200);
      expect((await e.pedir('get', url, 'admin')).status).toBe(200);
    });

    test('un cliente no puede darse el rol de administrador', async () => {
      const res = await e.pedir('put', `/users/${e.usuarios.cliente.id}`, 'cliente', { role: 'admin' });
      expect(res.status).toBe(403);
    });

    test('pedido: ni verlo ni cancelarlo', async () => {
      const orden = await e.crearOrden('cliente');
      expect((await e.pedir('get', `/orders/${orden}`, 'otro')).status).toBe(403);
      expect((await e.pedir('post', `/orders/${orden}/cancel`, 'otro')).status).toBe(404);
      const { rows } = await e.query('SELECT estado FROM ordenes WHERE id = $1', [orden]);
      expect(rows[0].estado).toBe('pendiente');
      expect((await e.pedir('get', `/orders/${orden}`, 'cliente')).status).toBe(200);
      expect((await e.pedir('get', `/orders/${orden}`, 'admin')).status).toBe(200);
      expect((await e.pedir('post', `/orders/${orden}/cancel`, 'cliente')).status).toBe(200);
    });

    test('estado de un pedido: solo lo cambia un administrador, ni siquiera su dueño', async () => {
      const orden = await e.crearOrden('cliente', 'completada');
      const cambiar = (quien) => e.pedir('put', `/orders/${orden}/status`, quien, { estado: 'reembolsada' });
      expect((await cambiar('otro')).status).toBe(403);
      expect((await cambiar('cliente')).status).toBe(403);
      expect((await cambiar('admin')).status).toBe(200);
    });

    test('asientos: un cliente no los ocupa ni los libera', async () => {
      const cuerpo = { seatIds: [e.ids.asiento] };
      expect((await e.pedir('post', `/functions/${e.ids.funcion}/seats/release`, 'cliente', cuerpo)).status).toBe(403);
      expect((await e.pedir('post', `/functions/${e.ids.funcion}/seats/reserve`, 'cliente', cuerpo)).status).toBe(403);
      const { rows } = await e.query('SELECT esta_ocupado FROM asientos WHERE id = $1', [e.ids.asiento]);
      expect(rows[0].esta_ocupado).toBe(true);
    });

    test('código de recompensa: ajeno responde como si no existiera', async () => {
      const codigo = await e.crearCanje('cliente', 'CODIGO0001');
      expect((await e.pedir('get', `/rewards/validate/${codigo}`, 'otro')).status).toBe(404);
      expect((await e.pedir('patch', `/rewards/use/${codigo}`, 'otro')).status).toBe(404);
      expect((await e.pedir('get', `/rewards/validate/${codigo}`, 'cliente')).body.data.valid).toBe(true);
      expect((await e.pedir('patch', `/rewards/use/${codigo}`, 'cliente')).status).toBe(200);
      expect((await e.pedir('patch', `/rewards/use/${codigo}`, 'cliente')).status).toBe(400);
      const ajeno = await e.crearCanje('cliente', 'CODIGO0002');
      expect((await e.pedir('patch', `/rewards/use/${ajeno}`, 'admin')).status).toBe(200);
    });

    test('comentario: solo su autor lo cambia o lo borra', async () => {
      const id = await e.crearComentario('cliente');
      const cambio = { titulo: 'Otro título', contenido: 'Otro contenido de prueba' };
      expect((await e.pedir('put', `/comments/${id}`, 'otro', cambio)).status).toBe(403);
      expect((await e.pedir('delete', `/comments/${id}`, 'otro')).status).toBe(404);
      expect((await e.pedir('put', `/comments/${id}`, 'cliente', cambio)).status).toBe(200);
      const respuesta = await e.pedir('post', `/comments/${id}/replies`, 'cliente', { contenido: 'Una respuesta' });
      expect((await e.pedir('delete', `/comments/replies/${respuesta.body.data.id}`, 'otro')).status).toBe(404);
      expect((await e.pedir('delete', `/comments/${id}`, 'cliente')).status).toBe(200);
    });

    test('comentario oculto: solo lo ven su autor y los administradores', async () => {
      const id = await e.crearComentario('cliente', 'oculto');
      expect((await e.pedir('get', `/comments/${id}`, 'otro')).status).toBe(404);
      expect((await e.pedir('get', `/comments/${id}`, 'cliente')).status).toBe(200);
      expect((await e.pedir('get', `/comments/${id}`, 'admin')).status).toBe(200);
    });
  });

  describe('Cambios con la sesión ya abierta', () => {
    test('un administrador pasado a cliente pierde el acceso en la siguiente petición', async () => {
      expect((await e.pedir('get', '/users/', 'admin2')).status).toBe(200);
      const url = `/users/${e.usuarios.admin2.id}`;
      expect((await e.pedir('put', url, 'admin', { role: 'cliente' })).status).toBe(200);
      expect((await e.pedir('get', '/users/', 'admin2')).status).toBe(403);
      expect((await e.pedir('put', url, 'admin', { role: 'admin' })).status).toBe(200);
      expect((await e.pedir('get', '/users/', 'admin2')).status).toBe(200);
    });

    test('una cuenta desactivada queda fuera en la siguiente petición', async () => {
      expect((await e.pedir('get', '/orders/', 'otro')).status).toBe(200);
      expect((await e.pedir('patch', `/users/${e.usuarios.otro.id}/status`, 'admin')).status).toBe(200);
      expect((await e.pedir('get', '/orders/', 'otro')).status).toBe(401);
    });
  });
});
