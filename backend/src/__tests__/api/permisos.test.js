/** Quién puede usar cada ruta. La lista está en rutas.js */
const { crearEntorno } = require('./entorno');
const { RUTAS, partes } = require('./rutas');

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

  test.each([...RUTAS.sesion, ...RUTAS.dueno, ...RUTAS.personal, ...RUTAS.admin])('%s: sin sesión responde 401', async (ruta) => {
    const res = await e.pedir(...partes(ruta));
    expect(res.status).toBe(401);
  });

  test.each(RUTAS.sesion)('%s: un cliente puede usarla', async (ruta) => {
    const [metodo, url] = partes(ruta);
    // Salir cierra la sesión: se prueba con la de otro usuario para no afectar al resto
    const res = await e.pedir(metodo, url, url === '/auth/logout' ? 'temporal' : 'cliente');
    expect([401, 403]).not.toContain(res.status);
  });

  if (RUTAS.personal.length) {
    test.each(RUTAS.personal)('%s: solo el personal del cine', async (ruta) => {
      const [metodo, url] = partes(ruta);
      expect((await e.pedir(metodo, url, 'cliente')).status).toBe(403);
      for (const usuario of ['empleado', 'admin']) expect([401, 403]).not.toContain((await e.pedir(metodo, url, usuario)).status);
    });

    test.each(RUTAS.admin)('%s: no entra un empleado', async (ruta) => {
      expect((await e.pedir(...partes(ruta), 'empleado')).status).toBe(403);
    });
  }

  test.each(RUTAS.admin)('%s: solo administradores', async (ruta) => {
    const [metodo, url] = partes(ruta);
    expect((await e.pedir(metodo, url, 'cliente')).status).toBe(403);
    expect([401, 403]).not.toContain((await e.pedir(metodo, url, 'admin')).status);
  });

  describe('Datos de otra persona', () => {
    test('perfil: no lo cambia otra persona', async () => {
      const url = `/users/${e.usuarios.cliente.id}`;
      expect((await e.pedir('put', url, 'otro', { nombre: 'Cambiado' })).status).toBe(403);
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

    test('código de recompensa: ajeno responde como si no existiera', async () => {
      const codigo = await e.crearCanje('cliente', 'CODIGO0001');
      expect((await e.pedir('patch', `/rewards/use/${codigo}`, 'otro')).status).toBe(404);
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

    test('comentario oculto: sus respuestas no se muestran', async () => {
      const id = await e.crearComentario('cliente', 'oculto');
      await e.query("INSERT INTO respuestas_comentarios (comentario_id, usuario_id, contenido) VALUES ($1, $2, 'Respuesta')", [id, e.usuarios.otro.id]);
      expect((await e.pedir('get', `/comments/${id}/replies`)).body.data).toEqual([]);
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
      expect((await e.pedir('patch', `/users/${e.usuarios.otro.id}/status`, 'admin', { activo: false })).status).toBe(200);
      expect((await e.pedir('get', '/orders/', 'otro')).status).toBe(401);
    });
  });
});
