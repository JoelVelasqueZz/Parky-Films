/** Historial de actividad y paginación de comentarios */
const { crearEntorno } = require('./entorno');

describe('Historial y listas de comentarios', () => {
  let e;
  beforeAll(async () => {
    e = await crearEntorno();
  });
  afterAll(() => e.cerrar());

  const hoy = async () => (await e.query('SELECT CURRENT_DATE::text AS dia')).rows[0].dia;

  test('la misma actividad no se anota dos veces en 30 segundos, y después sí', async () => {
    const ver = () => e.pedir('post', '/history', 'cliente', { peliculaId: e.ids.pelicula, tipoAccion: 'vista' });
    expect((await ver()).status).toBe(201);
    expect((await ver()).status).toBe(409);
    await e.query("UPDATE historial SET fecha_vista = fecha_vista - INTERVAL '31 seconds'");
    expect((await ver()).status).toBe(201);
  });

  test('el filtro de fechas incluye el último día entero', async () => {
    const dia = await hoy();
    const total = async (filtro) => (await e.pedir('get', `/history?${filtro}`, 'cliente')).body.pagination.total;
    expect(await total(`fechaDesde=${dia}&fechaHasta=${dia}`)).toBeGreaterThan(0);
    expect(await total('fechaHasta=2020-01-01')).toBe(0);
  });

  test('las listas de comentarios dicen cuántas páginas hay', async () => {
    for (let i = 0; i < 3; i++) await e.crearComentario('cliente');
    for (const ruta of ['/comments/suggestions-with-reactions', '/comments/user/my-comments-with-reactions']) {
      const { body } = await e.pedir('get', `${ruta}?limit=2&page=2`, 'cliente');
      expect(body.data).toHaveLength(1);
      expect(body.pagination).toEqual({ page: 2, limit: 2, total: 3, totalPages: 2 });
    }
  });
});
