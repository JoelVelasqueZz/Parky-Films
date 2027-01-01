/** Aceptación: funciones sin cruces, clasificación, filtros, etiquetas y tarifas */
const { crearCine } = require('./fase5');

describe('Funciones', () => {
  let c;
  let pelicula;
  beforeAll(async () => {
    c = await crearCine();
    pelicula = await c.crearPelicula({ titulo: 'Dos horas', minutos: 120 });
  });
  afterAll(() => c.cerrar());

  const programar = async (cambios) =>
    c.pedir('post', '/functions', 'admin', {
      peliculaId: pelicula,
      fecha: await c.hoy(10),
      hora: '18:00',
      sala: 'Sala 1',
      precio: 5,
      ...cambios
    });

  test('no admite cruces, contando 20 minutos de limpieza', async () => {
    expect((await programar({})).status).toBe(201);
    // Termina 20:00 y la sala queda libre 20:20
    for (const hora of ['18:00', '17:00', '19:00', '20:19', '15:41']) {
      const { status, body } = await programar({ hora });
      expect([hora, status, body.code]).toEqual([hora, 409, 'ROOM_BUSY']);
    }
    expect((await programar({ hora: '20:20' })).status).toBe(201);
    expect((await programar({ hora: '15:40' })).status).toBe(201);
    expect((await programar({ hora: '19:00', sala: 'Sala 2' })).status).toBe(201);
  });

  test('también cuando la anterior pasa de la medianoche', async () => {
    const fecha = await c.hoy(20);
    expect((await programar({ fecha, hora: '23:00' })).status).toBe(201);
    expect((await programar({ fecha: await c.hoy(21), hora: '01:00' })).status).toBe(409);
    expect((await programar({ fecha: await c.hoy(21), hora: '01:20' })).status).toBe(201);
  });

  test('dos administradores a la vez: entra una sola', async () => {
    const fecha = await c.hoy(30);
    const respuestas = await Promise.all(
      ['10:00', '10:30', '11:00', '11:30'].map((hora, i) =>
        c.pedir('post', '/functions', i % 2 ? 'admin' : 'admin2', { peliculaId: pelicula, fecha, hora, sala: 'Sala 3', precio: 5 })
      )
    );
    expect(respuestas.filter((r) => r.status === 201)).toHaveLength(1);
    expect(respuestas.filter((r) => r.status === 409)).toHaveLength(3);
  });

  test('cambiar una función tampoco puede crear un cruce', async () => {
    const fecha = await c.hoy(40);
    await programar({ fecha, hora: '10:00' });
    const otra = (await programar({ fecha, hora: '15:00' })).body.data.funcion.id;
    const { status } = await c.pedir('put', `/functions/${otra}`, 'admin', { hora: '11:00' });
    expect(status).toBe(409);
  });

  test('filtra por fecha, formato, idioma, clasificación y horario', async () => {
    const adulta = await c.crearPelicula({ titulo: 'Para mayores', clasificacion: '18+' });
    const fecha = await c.hoy(50);
    await programar({ fecha, hora: '10:00', idioma: 'subtitulada', formato: '3D', peliculaId: adulta });
    await programar({ fecha, hora: '21:00' });
    const listar = async (consulta) => (await c.pedir('get', `/functions?fecha=${fecha}&${consulta}`)).body.data;
    expect(await listar('')).toHaveLength(2);
    expect((await listar('formato=3D'))[0]).toMatchObject({ idioma: 'subtitulada', clasificacion: '18+' });
    expect(await listar('idioma=subtitulada')).toHaveLength(1);
    expect(await listar('clasificacion=18%2B')).toHaveLength(1);
    expect(await listar('horario=manana')).toHaveLength(1);
    expect(await listar('horario=noche')).toHaveLength(1);
    expect(await listar('horario=tarde')).toHaveLength(0);
    expect((await c.pedir('get', '/functions?formato=8K')).status).toBe(400);
    const peliculas = (await c.pedir('get', `/movies?fecha=${fecha}&idioma=subtitulada`)).body.data;
    expect(peliculas.map((p) => p.titulo)).toEqual(['Para mayores']);
  });

  test('no vende entradas de niño en 15+ ni 18+', async () => {
    for (const clasificacion of ['15+', '18+']) {
      const funcionId = await c.crearFuncion({ pelicula: await c.crearPelicula({ clasificacion }) });
      const { status, body } = await c.reservar('cliente', funcionId, ['A1:nino']);
      expect([status, body.code]).toEqual([400, 'CHILD_NOT_ALLOWED']);
    }
    const apta = await c.crearFuncion({ pelicula: await c.crearPelicula({ clasificacion: '12+' }) });
    expect((await c.reservar('cliente', apta, ['A1:nino'])).status).toBeLessThan(300);
  });

  test('pre-venta antes del estreno, estreno del día 1 al 7 y después nada', async () => {
    const etiqueta = async (estreno) => {
      const id = await c.crearPelicula({ titulo: `Estreno ${estreno}`, estreno });
      await c.crearFuncion({ pelicula: id, minutos: 40 * 24 * 60 });
      return (await c.pedir('get', `/movies/${id}`)).body.data.etiqueta;
    };
    expect(await etiqueta(1)).toBe('preventa');
    expect(await etiqueta(0)).toBe('estreno');
    expect(await etiqueta(-6)).toBe('estreno');
    expect(await etiqueta(-7)).toBeNull();
  });

  test('propone el precio por formato y avisa del 30 % del martes, que se descuenta al pagar', async () => {
    const sugerido = async (dia, formato) =>
      (await c.pedir('get', `/functions/price?fecha=${dia}&formato=${formato}`, 'admin')).body.data;
    await c.query("UPDATE promociones SET activa = true WHERE clave = 'martes_cine'");
    // 2027-01-04 es lunes y 2027-01-05, martes
    const lunes = await sugerido('2027-01-04', '2D');
    expect(lunes.descuento).toBe(0);
    // El precio no llega ya rebajado: si no, el martes se descontaría dos veces
    expect(await sugerido('2027-01-05', '2D')).toEqual({ base: lunes.base, descuento: 30, precio: lunes.precio });
    expect((await sugerido('2027-01-05', 'IMAX')).descuento).toBe(0);
    expect((await sugerido('2027-01-04', 'IMAX')).precio).toBeGreaterThan(lunes.precio);
    await c.query('UPDATE promociones SET activa = false');
    expect((await sugerido('2027-01-05', '2D')).descuento).toBe(0);
  });

  test('explica las clasificaciones oficiales y los formatos', async () => {
    const { data } = (await c.pedir('get', '/functions/catalog')).body;
    expect(data.clasificaciones.map((x) => x.id)).toEqual(['TP', '0-6', '6-12', 'S12', '12+', '15+', '18+']);
    for (const item of [...data.clasificaciones, ...data.formatos]) expect(item.explicacion.length).toBeGreaterThan(10);
    expect(data.idiomas.map((x) => x.id)).toEqual(['doblada', 'subtitulada', 'original']);
  });

  test('una función con entradas vendidas no se borra ni se mueve sin avisar', async () => {
    const funcionId = await c.crearFuncion();
    await c.comprar('cliente', { funcionId });
    const borrar = await c.pedir('delete', `/functions/${funcionId}`, 'admin');
    expect([borrar.status, borrar.body.code]).toEqual([409, 'HAS_SALES']);
    const mover = await c.pedir('put', `/functions/${funcionId}`, 'admin', { fecha: await c.hoy(9), hora: '12:00' });
    expect([mover.status, mover.body.code]).toEqual([409, 'HAS_SALES']);
    const { peliculaId } = await c.dato('SELECT pelicula_id AS "peliculaId" FROM funciones_cine WHERE id = $1', [funcionId]);
    expect((await c.pedir('delete', `/movies/${peliculaId}`, 'admin')).body.code).toBe('HAS_SALES');
  });
});
