/** Reseñas y sugerencias: las listas son públicas, pero marcan la reacción de quien las pide */
const { crearEntorno } = require('./entorno');

describe('Reacción propia en las listas de comentarios', () => {
  let e, rutas;
  beforeAll(async () => {
    e = await crearEntorno();
    await e.irAlCine('cliente', e.ids.pelicula);
    const resena = await e.pedir('post', '/comments', 'cliente', {
      tipo: 'pelicula',
      peliculaId: e.ids.pelicula,
      titulo: 'Título',
      contenido: 'Un contenido largo',
      puntuacion: 4
    });
    const sugerencia = await e.crearComentario('cliente');
    for (const id of [resena.body.data.id, sugerencia]) {
      await e.pedir('post', `/comments/${id}/reactions`, 'otro', { tipo: 'like' });
    }
    rutas = [
      [`/comments/movie/${e.ids.pelicula}/with-reactions`, (data) => data.comentarios],
      ['/comments/suggestions-with-reactions', (data) => data]
    ];
  });
  afterAll(() => e.cerrar());

  const reacciones = async (usuario) => {
    const vistas = [];
    for (const [ruta, lista] of rutas) {
      const res = await e.pedir('get', ruta, usuario);
      expect(res.status).toBe(200);
      vistas.push(lista(res.body.data)[0].userReaction);
    }
    return vistas;
  };

  test('quien reaccionó la recibe marcada', async () => {
    expect(await reacciones('otro')).toEqual(['like', 'like']);
  });

  test('otra persona y quien no inició sesión la reciben sin marcar', async () => {
    expect(await reacciones('cliente')).toEqual([null, null]);
    expect(await reacciones(null)).toEqual([null, null]);
  });

  test('un token que ya no sirve no impide leer: se atiende como visitante', async () => {
    const res = await e.request(e.app).get(`/api${rutas[0][0]}`).set('Authorization', 'Bearer no-sirve');
    expect(res.status).toBe(200);
    expect(res.body.data.comentarios[0].userReaction).toBeNull();
  });
});
