/** Un administrador oculta una reseña o una sugerencia y la vuelve a mostrar */
const { crearEntorno } = require('./entorno');

describe('Ocultar reseñas y sugerencias', () => {
  let e, resena;
  const publicas = async () => (await e.pedir('get', `/comments/movie/${e.ids.pelicula}/with-reactions`)).body.data;
  const panel = async (estado) => (await e.pedir('get', `/comments/admin?estado=${estado}`, 'admin')).body;
  const cambiar = (id, estado, usuario = 'admin') => e.pedir('patch', `/comments/${id}/status`, usuario, { estado });

  beforeAll(async () => {
    e = await crearEntorno();
    await e.irAlCine('cliente', e.ids.pelicula);
    const res = await e.pedir('post', '/comments', 'cliente', {
      tipo: 'pelicula',
      peliculaId: e.ids.pelicula,
      titulo: 'Título',
      contenido: 'Un contenido largo',
      puntuacion: 1
    });
    resena = res.body.data.id;
    await e.pedir('post', `/comments/${resena}/replies`, 'otro', { contenido: 'Una respuesta' });
  });
  afterAll(() => e.cerrar());

  test('solo un administrador puede hacerlo', async () => {
    expect((await cambiar(resena, 'oculto', 'cliente')).status).toBe(403);
    expect((await cambiar(resena, 'oculto', 'empleado')).status).toBe(403);
    expect((await e.pedir('get', '/comments/admin', 'empleado')).status).toBe(403);
    expect((await publicas()).comentarios).toHaveLength(1);
  });

  test('oculta deja de verse, no cuenta en la nota y se puede volver a mostrar', async () => {
    expect((await cambiar(resena, 'oculto')).status).toBe(200);
    const { comentarios, estadisticas } = await publicas();
    expect(comentarios).toHaveLength(0);
    expect(estadisticas.totalComentarios).toBe(0);
    expect((await e.pedir('get', `/comments/${resena}/replies`)).body.data).toEqual([]);
    expect((await panel('activo')).data).toEqual([]);
    expect((await panel('oculto')).data).toEqual([
      expect.objectContaining({ id: resena, usuarioNombre: 'Usuario cliente', peliculaTitulo: 'Película de prueba' })
    ]);

    expect((await cambiar(resena, 'activo')).status).toBe(200);
    const [visible] = (await publicas()).comentarios;
    expect(visible.id).toBe(resena);
    expect(visible.fechaActualizacion).toBe(visible.fechaCreacion);
  });

  test('rechaza otro estado y un comentario que no existe', async () => {
    expect((await cambiar(resena, 'borrado')).status).toBe(400);
    expect((await cambiar(999999, 'oculto')).status).toBe(404);
  });
});
