/** Aceptación: géneros y formato favoritos, y cómo cambian «Elegidas para ti» */
const fs = require('fs');
const path = require('path');
const { crearCine } = require('./fase5');

describe('Preferencias', () => {
  let c;
  let peliculas;
  beforeAll(async () => {
    c = await crearCine();
    const crear = async (titulo, genero, rating) => {
      const id = await c.crearPelicula({ titulo });
      await c.query('UPDATE peliculas SET genero = $2, rating = $3 WHERE id = $1', [id, genero, rating]);
      return id;
    };
    peliculas = {
      susto: await crear('Susto', 'Terror', 5),
      grito: await crear('Grito', 'Terror', 7),
      beso: await crear('Beso', 'Romance', 9),
      risa: await crear('Risa', 'Comedia', 8)
    };
  });
  afterAll(() => c.cerrar());

  const guardar = (cuerpo, usuario = 'cliente') => c.pedir('put', '/account/preferences', usuario, cuerpo);
  const preferencias = async (usuario = 'cliente') => (await c.pedir('get', '/account', usuario)).body.data.preferencias;
  const elegidas = async (usuario = 'cliente') => (await c.pedir('get', '/movies/recommendations', usuario)).body.data.map((p) => p.id);

  test('empiezan vacías, se guardan en la cuenta y se pueden vaciar', async () => {
    expect(await preferencias()).toEqual({ generos: [], formato: null });
    const { status, body } = await guardar({ generos: ['Terror', 'Comedia', 'Terror'], formato: 'IMAX' });
    expect(status).toBe(200);
    expect(body.data.preferencias).toEqual({ generos: ['Terror', 'Comedia'], formato: 'IMAX' });
    expect(await preferencias('otro')).toEqual({ generos: [], formato: null });
    await guardar({ generos: [], formato: null });
    expect(await preferencias()).toEqual({ generos: [], formato: null });
  });

  test('unos géneros que no son una lista se rechazan', async () => {
    for (const generos of [null, 'Terror', [1]]) expect((await guardar({ generos })).status).toBe(400);
  });

  test('cada dato va por su cuenta: un permiso no borra los géneros', async () => {
    await guardar({ generos: ['Terror'], formato: '3D' });
    await guardar({ promociones: true });
    await guardar({ formato: null });
    const cuenta = (await c.pedir('get', '/account', 'cliente')).body.data;
    expect(cuenta.preferencias).toEqual({ generos: ['Terror'], formato: null });
    expect(cuenta.permisos.promociones).toBe(true);
  });

  test('rechaza lo que no es un género o un formato', async () => {
    for (const malo of [
      { generos: 'Terror' }, { generos: [1] }, { generos: [''] }, { generos: ['x'.repeat(101)] },
      { generos: Array(21).fill('Terror') }, { formato: '8K' }, { formato: 3 }
    ]) {
      expect((await guardar(malo)).status).toBe(400);
    }
  });

  test('primero salen los géneros elegidos y, dentro de ellos, las que tienen función en el formato elegido', async () => {
    await guardar({ generos: [], formato: null });
    const antes = await elegidas();
    expect(antes[0]).not.toBe(peliculas.susto);
    await guardar({ generos: ['Terror'] });
    expect((await elegidas()).slice(0, 2)).toEqual([peliculas.grito, peliculas.susto]);
    await c.crearFuncion({ pelicula: peliculas.susto, formato: '3D' });
    await c.crearFuncion({ pelicula: peliculas.grito, formato: '2D' });
    await guardar({ formato: '3D' });
    const lista = await elegidas();
    expect(lista.slice(0, 2)).toEqual([peliculas.susto, peliculas.grito]);
    // Se completa con las de siempre, sin repetir
    expect(lista.length).toBeGreaterThan(2);
    expect(lista.length).toBeLessThanOrEqual(8);
    expect(new Set(lista).size).toBe(lista.length);
  });

  test('una función que ya empezó o se canceló no cuenta para el formato', async () => {
    const funcionId = await c.crearFuncion({ pelicula: peliculas.beso, formato: '4DX' });
    await guardar({ generos: [], formato: '4DX' });
    expect((await elegidas())[0]).toBe(peliculas.beso);
    await guardar({ generos: ['Terror', 'Romance'] });
    await c.crearFuncion({ pelicula: peliculas.susto, formato: '4DX' });
    expect((await elegidas())[0]).toBe(peliculas.beso);
    await c.mover(funcionId, -10);
    expect((await elegidas())[0]).toBe(peliculas.susto);
    await c.mover(funcionId, 24 * 60);
    expect((await elegidas())[0]).toBe(peliculas.beso);
    await c.query("UPDATE funciones_cine SET estado = 'cancelada' WHERE id = $1", [funcionId]);
    expect((await elegidas())[0]).toBe(peliculas.susto);
  });

  test('las compras solo se miran con permiso', async () => {
    const funcionId = await c.crearFuncion({ pelicula: peliculas.susto });
    expect((await c.comprar('cliente', { funcionId })).status).toBe(201);
    await guardar({ generos: ['Terror'], formato: null, recomendaciones: false });
    expect(await elegidas()).toContain(peliculas.susto);
    await guardar({ recomendaciones: true });
    expect(await elegidas()).not.toContain(peliculas.susto); // ya la compró
  });

  test('al eliminar la cuenta se borran, y la auditoría no las copia', async () => {
    await guardar({ generos: ['Terror'], formato: 'IMAX' }, 'temporal');
    const { rows } = await c.query(
      "SELECT coalesce(datos_anteriores::text, '') || coalesce(datos_nuevos::text, '') AS texto FROM auditoria_sistema WHERE tabla_afectada = 'usuarios'"
    );
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.map((r) => r.texto).join()).not.toMatch(/generos_favoritos|formato_favorito/);
    const { status } = await c.pedir('post', '/account/delete', 'temporal', { password: c.CLAVE });
    expect(status).toBe(200);
    const fila = await c.dato('SELECT generos_favoritos AS generos, formato_favorito AS formato FROM usuarios WHERE id = $1', [c.usuarios.temporal.id]);
    expect(fila).toEqual({ generos: [], formato: null });
  });

  test('la migración 008 se puede repetir y conserva lo guardado', async () => {
    await guardar({ generos: ['Terror'], formato: 'IMAX' });
    const contar = () => c.dato('SELECT (SELECT COUNT(*) FROM usuarios)::int AS u, (SELECT COUNT(*) FROM ordenes)::int AS o');
    const antes = await contar();
    const sql = fs.readFileSync(path.join(__dirname, '..', '..', '..', 'db', 'migrations', '008_preferencias.sql'), 'utf8');
    await c.query(sql);
    await c.query(sql);
    expect(await contar()).toEqual(antes);
    expect(await preferencias()).toEqual({ generos: ['Terror'], formato: 'IMAX' });
  });
});
