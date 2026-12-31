/** Quien mira las reseñas sabe si puede escribir la suya */
const { crearEntorno } = require('./entorno');

describe('Quién puede reseñar', () => {
  let e;
  beforeAll(async () => {
    e = await crearEntorno();
  });
  afterAll(() => e.cerrar());

  const permiso = async (usuario) =>
    (await e.pedir('get', `/comments/movie/${e.ids.pelicula}/with-reactions`, usuario)).body.data.permisoResena;

  test('la lista lo dice antes de escribir, con la misma regla que al publicar', async () => {
    expect(await permiso(null)).toBeNull();
    expect(await permiso('cliente')).toBe('sin_ver');
    await e.irAlCine('cliente', e.ids.pelicula);
    expect(await permiso('cliente')).toBe('puede');
    const resena = { tipo: 'pelicula', peliculaId: e.ids.pelicula, titulo: 'Título', contenido: 'Un contenido largo', puntuacion: 4 };
    const { status, body } = await e.pedir('post', '/comments', 'cliente', resena);
    expect(status).toBe(201);
    expect(await permiso('cliente')).toBe('hecha');
    // Una que el administrador ocultó no se puede reemplazar con otra
    await e.query("UPDATE comentarios SET estado = 'oculto' WHERE id = $1", [body.data.id]);
    expect(await permiso('cliente')).toBe('hecha');
    expect((await e.pedir('post', '/comments', 'cliente', resena)).body.code).toBe('ALREADY_REVIEWED');
    expect(await permiso('otro')).toBe('sin_ver');
  });
});
