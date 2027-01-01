/**
 * Contrato de la API: todas las rutas responden con la misma forma.
 *   Correcto: { data } y, en las listas paginadas, pagination
 *   Fallo:    { code, error } y, si falla la validación, fields
 * Los campos van en camelCase, los importes y conteos son números, y los instantes llevan su zona.
 */
const { crearEntorno } = require('./entorno');
const { RUTAS, partes } = require('./rutas');

// Responden con una redirección a Google, no con datos
const REDIRECCIONES = ['GET /auth/google', 'GET /auth/google/callback'];
// Para acertar necesita la cookie que deja Google al volver; su forma correcta se cubre en google.test.js
const SOLO_FALLO = [
  'POST /auth/oauth/complete',
  // Necesita un token firmado por Google: se cubre en google-app.test.js
  'POST /auth/google/token',
  // Necesita a PayPal: se cubre en paypal.test.js
  'POST /checkout/payments/:clave/capture'
];

const MANANA = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];

/** Los incumplimientos del contrato dentro de un valor */
const problemasEn = (valor, ruta = 'data', clave = '') => {
  if (Array.isArray(valor)) return valor.flatMap((item, i) => problemasEn(item, `${ruta}[${i}]`, clave));
  if (valor && typeof valor === 'object') {
    return Object.entries(valor).flatMap(([nombre, dentro]) => [
      ...(nombre.includes('_') ? [`${ruta}.${nombre}: no está en camelCase`] : []),
      ...problemasEn(dentro, `${ruta}.${nombre}`, nombre)
    ]);
  }
  if (typeof valor !== 'string') return [];
  // `valor` es el texto de un ajuste: puede parecer un número
  if (clave !== 'valor' && /^-?\d+\.\d+$/.test(valor)) return [`${ruta}: número como texto (${valor})`];
  if (/^(total|cantidad|precio|puntos|subtotal|stock|ingresos)/i.test(clave) && /^-?\d+$/.test(valor)) {
    return [`${ruta}: número como texto (${valor})`];
  }
  if (/^\d{4}-\d{2}-\d{2}[T ]/.test(valor) && !/T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/.test(valor)) {
    return [`${ruta}: instante sin zona (${valor})`];
  }
  if (/^\d{2}:\d{2}:\d{2}$/.test(valor)) return [`${ruta}: hora con segundos (${valor})`];
  return [];
};

const problemas = ({ status, body }) => {
  const claves = Object.keys(body);
  if (status < 400) {
    const sobran = claves.filter((clave) => !['data', 'pagination'].includes(clave));
    return [
      ...(claves.includes('data') ? [] : ['falta data']),
      ...sobran.map((clave) => `sobra ${clave}`),
      ...problemasEn(body.data),
      ...problemasEn(body.pagination, 'pagination')
    ];
  }
  const sobran = claves.filter((clave) => !['code', 'error', 'fields'].includes(clave));
  return [
    ...(typeof body.code === 'string' ? [] : ['falta code']),
    ...(typeof body.error === 'string' ? [] : ['falta error']),
    ...sobran.map((clave) => `sobra ${clave}`),
    ...(body.fields || [])
      .filter((f) => typeof f.field !== 'string' || typeof f.message !== 'string')
      .map(() => 'fields mal formado')
  ];
};

describe('Contrato de la API', () => {
  let e;
  beforeAll(async () => {
    e = await crearEntorno();
  });
  afterAll(() => e.cerrar());

  const todas = Object.entries(RUTAS).flatMap(([acceso, rutas]) => rutas.map((ruta) => ({ acceso, ruta })));

  test('todos los rechazos tienen la misma forma', async () => {
    const malos = [];
    for (const { ruta } of todas.filter(({ ruta }) => !REDIRECCIONES.includes(ruta))) {
      const [metodo, url] = partes(ruta);
      // Sin sesión y con datos que no existen: o lo rechaza, o responde con la forma correcta
      const res = await e.pedir(metodo, url);
      malos.push(...problemas(res).map((p) => `${ruta} (${res.status}) ${p}`));
    }
    expect(malos).toEqual([]);
  });

  test('todas las rutas responden con la misma forma cuando aciertan', async () => {
    const { ids } = e;
    await e.query(
      "INSERT INTO configuracion_sistema (clave, valor, tipo) VALUES ('precio_vip_multiplicador', '1.5', 'number') ON CONFLICT DO NOTHING"
    );
    const probadas = new Set();
    const malos = [];

    /** Llama a la ruta, comprueba que acierta y que cumple el contrato, y devuelve sus datos */
    const acierta = async (ruta, url, usuario, cuerpo) => {
      const res = await e.pedir(ruta.split(' ')[0].toLowerCase(), url, usuario, cuerpo);
      probadas.add(ruta);
      if (res.status >= 400) malos.push(`${ruta} -> ${res.status} ${res.body.error}`);
      else malos.push(...problemas(res).map((p) => `${ruta} ${p}`));
      return res.body.data ?? {};
    };
    const fila = async (sql, params) => (await e.query(sql, params)).rows[0];

    // Cuentas
    await acierta('GET /health', '/health');
    await acierta('GET /config/tarifas', '/config/tarifas');
    await acierta('GET /legal/', '/legal');
    await acierta('GET /auth/providers', '/auth/providers');
    await acierta('POST /auth/google/nonce', '/auth/google/nonce');
    const nueva = { nombre: 'Persona Nueva', email: 'nueva@cine.test', password: 'clave-nueva-1' };
    await acierta('POST /auth/register', '/auth/register', null, { ...nueva, confirmarPassword: nueva.password, aceptaTerminos: true, mayorDe15: true });
    await acierta('POST /auth/login', '/auth/login', null, nueva);
    await acierta('GET /auth/verify', '/auth/verify', 'cliente');
    await acierta('POST /auth/forgot-password', '/auth/forgot-password', null, { email: nueva.email });
    const enlace = await require('../../modules/auth/password-reset.service').createToken(nueva.email);
    await acierta('GET /auth/validate-reset-token/:token', `/auth/validate-reset-token/${enlace.token}`);
    await acierta('POST /auth/reset-password', '/auth/reset-password', null, {
      token: enlace.token,
      newPassword: 'clave-nueva-2',
      confirmPassword: 'clave-nueva-2'
    });
    await acierta('PUT /auth/change-password', '/auth/change-password', 'otro', {
      currentPassword: e.CLAVE,
      newPassword: 'clave-nueva-3',
      confirmNewPassword: 'clave-nueva-3'
    });
    await acierta('GET /users/', '/users', 'admin');
    await acierta('PUT /users/:id', `/users/${e.usuarios.cliente.id}`, 'cliente', { nombre: 'Cliente Editado' });
    await acierta('PATCH /users/:id/status', `/users/${e.usuarios.temporal.id}/status`, 'admin', { activo: false });
    await acierta('POST /auth/logout', '/auth/logout', 'admin2');

    // Catálogo
    const pelicula = {
      titulo: 'Otra',
      sinopsis: 'Sinopsis',
      fechaEstreno: MANANA,
      genero: 'Drama',
      anio: 2026,
      director: 'D'
    };
    const creada = await acierta('POST /movies/', '/movies', 'admin', pelicula);
    await acierta('PUT /movies/:id', `/movies/${creada.id}`, 'admin', pelicula);
    await acierta('GET /movies/', '/movies');
    await acierta('GET /movies/search', '/movies/search?q=prueba');
    await acierta('GET /movies/genres', '/movies/genres');
    await acierta('GET /movies/:id', `/movies/${ids.pelicula}`);
    await acierta('GET /movies/recommendations', '/movies/recommendations', 'cliente');

    const funcion = { peliculaId: ids.pelicula, fecha: MANANA, hora: '18:30', sala: 'Sala 2', precio: 5 };
    const { funcion: nuevaFuncion } = await acierta('POST /functions/', '/functions', 'admin', funcion);
    await acierta('PUT /functions/:funcionId', `/functions/${nuevaFuncion.id}`, 'admin', {
      ...funcion,
      peliculaId: undefined,
      activo: true
    });
    await acierta('GET /functions/', '/functions');
    await acierta('GET /functions/catalog', '/functions/catalog');
    await acierta('GET /functions/price', '/functions/price?formato=3D', 'admin');
    await acierta('GET /functions/movie/:peliculaId', `/functions/movie/${ids.pelicula}`);
    await acierta('GET /functions/date/:fecha', `/functions/date/${MANANA}`);
    await acierta('GET /functions/:funcionId', `/functions/${ids.funcion}`);
    await acierta('GET /functions/:funcionId/seats', `/functions/${ids.funcion}/seats`);

    const estreno = {
      titulo: 'Estreno',
      sinopsis: 'Sinopsis',
      genero: 'Drama',
      director: 'D',
      poster: 'https://cine.test/p.jpg',
      fechaEstreno: '2030-01-01'
    };
    const anunciado = await acierta('POST /coming-soon/', '/coming-soon', 'admin', estreno);
    await acierta('PUT /coming-soon/:id', `/coming-soon/${anunciado.id}`, 'admin', estreno);
    await acierta('GET /coming-soon/', '/coming-soon');
    await acierta('GET /coming-soon/search', '/coming-soon/search?q=Estreno');
    await acierta('GET /coming-soon/:id', `/coming-soon/${anunciado.id}`);
    await acierta('POST /coming-soon/:id/presale', `/coming-soon/${anunciado.id}/presale`, 'admin');

    const producto = { nombre: 'Refresco', descripcion: 'Frío', precio: 2.5, categoria: 'Bebidas' };
    const bebida = await acierta('POST /bar/', '/bar', 'admin', producto);
    await acierta('PUT /bar/:id', `/bar/${bebida.id}`, 'admin', producto);
    await acierta('GET /bar/', '/bar');
    await acierta('GET /bar/categories', '/bar/categories');
    await acierta('GET /bar/:id', `/bar/${ids.producto}`);
    await acierta('PATCH /bar/:id/toggle-disponibilidad', `/bar/${bebida.id}/toggle-disponibilidad`, 'admin');

    await acierta('PUT /promotions/:clave', '/promotions/matine', 'admin', { activa: true });
    await acierta('GET /promotions/', '/promotions');
    await acierta('GET /promotions/admin', '/promotions/admin', 'admin');
    await e.query('UPDATE promociones SET activa = false');

    // Favoritas e historial
    await acierta('POST /favorites/', '/favorites', 'cliente', { peliculaId: ids.pelicula });
    await acierta('GET /favorites/', '/favorites', 'cliente');
    await acierta('GET /favorites/check/:peliculaId', `/favorites/check/${ids.pelicula}`, 'cliente');
    await acierta('GET /favorites/:userId', `/favorites/${e.usuarios.cliente.id}`, 'admin');
    await acierta('POST /history/', '/history', 'cliente', { peliculaId: ids.pelicula, tipoAccion: 'vista' });
    await acierta('GET /history/', '/history', 'cliente');
    await acierta('GET /history/stats', '/history/stats', 'cliente');
    await acierta('GET /history/:userId', `/history/${e.usuarios.cliente.id}`, 'admin');

    // Reservas
    const { rows: elegidos } = await e.query("SELECT id FROM asientos WHERE funcion_id = $1 AND fila || numero = 'A2'", [ids.funcion]);
    const reserva = await acierta('POST /holds/', '/holds', 'cliente', {
      funcionId: ids.funcion,
      asientos: [{ asientoId: elegidos[0].id, tipoEntrada: 'nino' }]
    });
    await acierta('GET /holds/current', '/holds/current', 'cliente');
    await acierta('DELETE /holds/:id', `/holds/${reserva.id}`, 'cliente');

    // Pago
    const compraNueva = { productos: [{ productoId: ids.producto, cantidad: 1 }] };
    const cliente = { nombre: 'Cliente', email: 'cliente@cine.test' };
    const clavePayPal = '00000000-0000-4000-8000-0000000000aa';
    await acierta('GET /checkout/options', '/checkout/options', 'cliente');
    await acierta('POST /checkout/quote', '/checkout/quote', 'cliente', compraNueva);
    const { id: reservaId } = await acierta('POST /holds/', '/holds', 'cliente', {
      funcionId: ids.funcion,
      asientos: [{ asientoId: elegidos[0].id, tipoEntrada: 'nino' }]
    });
    const compra = await acierta('POST /checkout/payments', '/checkout/payments', 'cliente', {
      ...compraNueva,
      reservaId,
      cliente,
      clave: '00000000-0000-4000-8000-0000000000bb',
      metodo: 'tarjeta',
      tarjeta: 'aprobada'
    });
    await e.query(
      `INSERT INTO pagos (usuario_id, clave, huella, metodo, estado, total, compra)
       SELECT usuario_id, $1, huella, 'paypal', 'esperando', total, compra FROM pagos LIMIT 1`,
      [clavePayPal]
    );
    await acierta('GET /checkout/payments/:clave', `/checkout/payments/${clavePayPal}`, 'cliente');
    await acierta('POST /checkout/payments/:clave/cancel', `/checkout/payments/${clavePayPal}/cancel`, 'cliente');

    // Compras
    await acierta('POST /points/welcome', '/points/welcome', 'cliente');
    await acierta('GET /orders/', '/orders', 'cliente');
    await acierta('GET /orders/stats', '/orders/stats', 'cliente');
    await acierta('GET /orders/tickets', '/orders/tickets', 'cliente');
    await acierta('GET /orders/:orderId', `/orders/${compra.ordenId}`, 'cliente');
    await acierta('GET /orders/:orderId/cancellation', `/orders/${compra.ordenId}/cancellation`, 'cliente');
    await acierta('POST /orders/:orderId/cancel', `/orders/${await e.crearOrden('cliente')}/cancel`, 'cliente');

    // Bar: se compra, se pide con el código de la pantalla y el personal lo entrega
    const [{ id: pedido }] = (
      await e.query(
        `INSERT INTO pedidos_bar (orden_id, dia) VALUES ($1, CURRENT_DATE) RETURNING orden_id AS id`,
        [await e.crearOrden('cliente', 'completada')]
      )
    ).rows;
    const pantalla = await acierta('GET /bar-orders/screen', '/bar-orders/screen', 'admin');
    await acierta('GET /bar-orders/mine', '/bar-orders/mine', 'cliente');
    await acierta('POST /bar-orders/request', '/bar-orders/request', 'cliente', { codigo: pantalla.codigo });
    await acierta('GET /bar-orders/', '/bar-orders', 'admin');
    await acierta('POST /bar-orders/scan', '/bar-orders/scan', 'admin', { codigo: 'PF-S1:ZZZZZZZZZZ' });
    await acierta('PATCH /bar-orders/:ordenId', `/bar-orders/${pedido}`, 'admin', { estado: 'listo' });

    // Puerta
    await acierta('GET /tickets/today', '/tickets/today', 'admin');
    await acierta('POST /tickets/validate', '/tickets/validate', 'admin', { codigo: 'ZZZZZZZZZZ' });

    // Puntos y recompensas
    await acierta('GET /points/', '/points', 'cliente');
    await acierta('GET /points/history', '/points/history', 'cliente');
    await acierta('GET /points/value/:puntos', '/points/value/100', 'cliente');
    const recompensa = {
      nombre: 'Combo',
      descripcion: 'Un premio de prueba',
      categoria: 'bar',
      puntosRequeridos: 5,
      tipo: 'producto',
      valor: 5,
      stock: 3
    };
    const premio = await acierta('POST /rewards/', '/rewards', 'admin', recompensa);
    await acierta('PUT /rewards/:id', `/rewards/${premio.id}`, 'admin', recompensa);
    await acierta('GET /rewards/', '/rewards', 'cliente');
    await acierta('GET /rewards/categories', '/rewards/categories', 'cliente');
    const canje = await acierta('POST /rewards/redeem/:id', `/rewards/redeem/${premio.id}`, 'cliente');
    await acierta('GET /rewards/my/redemptions', '/rewards/my/redemptions?incluirUsados=true', 'cliente');
    const codigo = canje.codigo ?? canje.codigoCanje;
    await acierta('PATCH /rewards/use/:codigo', `/rewards/use/${codigo}`, 'cliente');
    await acierta('GET /rewards/admin/stats', '/rewards/admin/stats', 'admin');

    // Cuenta, privacidad y soporte
    await acierta('GET /account/', '/account', 'cliente');
    await acierta('GET /account/level', '/account/level', 'cliente');
    await acierta('PUT /account/', '/account', 'cliente', { apellido: 'Prueba' });
    await acierta('PUT /account/preferences', '/account/preferences', 'cliente', { promociones: true });
    await acierta('PUT /account/billing', '/account/billing', 'cliente', { documentoTipo: 'cedula', documento: '1710034065', nombre: 'Cliente' });
    const tarjeta = await acierta('POST /account/cards', '/account/cards', 'cliente', { marca: 'Visa', ultimos4: '4242', mes: 12, anio: 2030 });
    await acierta('DELETE /account/cards/:id', `/account/cards/${tarjeta.id}`, 'cliente');
    const { version } = (await e.pedir('get', '/legal')).body.data;
    await acierta('POST /account/acceptances', '/account/acceptances', 'cliente', { version, aceptaTerminos: true, mayorDe15: true });
    const solicitud = await acierta('POST /support/', '/support', 'cliente', {
      nombre: 'Cliente',
      correo: 'cliente@cine.test',
      motivo: 'consulta',
      mensaje: 'Una consulta de prueba'
    });
    await acierta('GET /support/mine', '/support/mine', 'cliente');
    await acierta('GET /support/', '/support', 'admin');
    await acierta('PATCH /support/:id', `/support/${solicitud.id}`, 'admin', { estado: 'atendida' });
    const baja = { nombre: 'Se Va', email: 'seva@cine.test', password: 'clave-nueva-9', confirmarPassword: 'clave-nueva-9' };
    const { body } = await e.pedir('post', '/auth/register', null, { ...baja, aceptaTerminos: true, mayorDe15: true });
    e.usuarios.baja = { id: body.data.user.id, token: body.data.token };
    await acierta('POST /account/delete', '/account/delete', 'baja', { password: baja.password });

    // Reseñas
    await e.irAlCine('cliente', ids.pelicula);
    const resena = await acierta('POST /comments/', '/comments', 'cliente', {
      tipo: 'pelicula',
      peliculaId: ids.pelicula,
      titulo: 'Título',
      contenido: 'Un contenido largo',
      puntuacion: 4
    });
    const respuesta = await acierta(
      'POST /comments/:comentario_id/replies',
      `/comments/${resena.id}/replies`,
      'admin',
      {
        contenido: 'Gracias'
      }
    );
    await acierta('POST /comments/:id/reactions', `/comments/${resena.id}/reactions`, 'admin', { tipo: 'like' });
    await acierta('PUT /comments/:id', `/comments/${resena.id}`, 'cliente', {
      titulo: 'Otro',
      contenido: 'Otro contenido',
      puntuacion: 5
    });
    await acierta('GET /comments/:comentario_id/replies', `/comments/${resena.id}/replies`);
    await acierta('GET /comments/movie/:pelicula_id/with-reactions', `/comments/movie/${ids.pelicula}/with-reactions`);
    await acierta('GET /comments/suggestions-with-reactions', '/comments/suggestions-with-reactions');
    await acierta(
      'GET /comments/user/my-comments-with-reactions',
      '/comments/user/my-comments-with-reactions',
      'cliente'
    );
    await acierta('GET /comments/admin', '/comments/admin', 'admin');
    await acierta('PATCH /comments/:id/status', `/comments/${resena.id}/status`, 'admin', { estado: 'activo' });
    await acierta('DELETE /comments/replies/:reply_id', `/comments/replies/${respuesta.id}`, 'admin');
    await acierta('DELETE /comments/:id', `/comments/${resena.id}`, 'cliente');

    // Administración (con las compras anteriores ya en la base)
    for (const ruta of [
      'stats',
      'bar-stats',
      'system/metrics',
      'system/alerts',
      'system/alerts/summary',
      'system/stats',
      'config'
    ]) {
      await acierta(`GET /admin/${ruta}`, `/admin/${ruta}`, 'admin');
    }
    const alerta = await fila(
      "INSERT INTO alertas_sistema (tipo, mensaje, severidad) VALUES ('prueba', 'Alerta', 'alta') RETURNING id"
    );
    await acierta('POST /admin/system/alerts/mark-reviewed', '/admin/system/alerts/mark-reviewed', 'admin', {
      alertIds: [alerta.id]
    });
    await acierta('PUT /admin/config/:clave', '/admin/config/precio_vip_multiplicador', 'admin', { valor: '1.5' });
    for (const ruta of ['activity', 'orders', 'users', 'errors', 'stats']) {
      await acierta(`GET /logs/${ruta}`, `/logs/${ruta}`, 'admin');
    }
    for (const ruta of ['ocupacion', 'ventas', 'peliculas', 'bar', 'usuarios', 'combinado', 'ejecutivo']) {
      await acierta(`GET /reports/${ruta}`, `/reports/${ruta}`, 'admin');
    }

    // Lo que borra va al final
    await acierta('DELETE /favorites/:peliculaId', `/favorites/${ids.pelicula}`, 'cliente');
    await acierta('DELETE /favorites/clear', '/favorites/clear', 'cliente');
    await acierta('DELETE /history/clear', '/history/clear', 'cliente');
    await acierta('DELETE /bar/:id', `/bar/${bebida.id}`, 'admin');
    await acierta('DELETE /coming-soon/:id', `/coming-soon/${anunciado.id}`, 'admin');
    // Una función vendida se mueve, quien compró acepta y después el cine la cancela
    const vendida = await e.query(
      `INSERT INTO funciones_cine (pelicula_id, fecha, hora, sala, precio, asientos_disponibles)
       VALUES ($1, CURRENT_DATE + 20, '10:00', 'Sala 3', 5, 1) RETURNING id`,
      [ids.pelicula]
    );
    const funcionId = vendida.rows[0].id;
    const ordenVendida = await e.crearOrden('cliente', 'completada');
    await e.query(
      `INSERT INTO orden_items_peliculas (orden_id, funcion_id, cantidad, precio_unitario, subtotal) VALUES ($1, $2, 1, 5, 5)`,
      [ordenVendida, funcionId]
    );
    const [{ dia }] = (await e.query('SELECT (CURRENT_DATE + 21)::text AS dia')).rows;
    await acierta('POST /functions/:funcionId/reschedule', `/functions/${funcionId}/reschedule`, 'admin', {
      fecha: dia,
      hora: '11:00',
      motivo: 'Prueba'
    });
    await acierta('POST /orders/:orderId/change-response', `/orders/${ordenVendida}/change-response`, 'cliente', {
      respuesta: 'aceptar'
    });
    await acierta('POST /functions/:funcionId/cancel', `/functions/${funcionId}/cancel`, 'admin', { motivo: 'Prueba' });

    await acierta('DELETE /functions/:funcionId', `/functions/${nuevaFuncion.id}`, 'admin');
    await acierta('DELETE /movies/:id', `/movies/${creada.id}`, 'admin');
    await acierta('DELETE /rewards/:id', `/rewards/${premio.id}`, 'admin');

    expect(malos).toEqual([]);
    const sinProbar = todas
      .map(({ ruta }) => ruta)
      .filter((ruta) => !probadas.has(ruta) && !REDIRECCIONES.includes(ruta) && !SOLO_FALLO.includes(ruta));
    expect(sinProbar).toEqual([]);
  }, 60000);
});
