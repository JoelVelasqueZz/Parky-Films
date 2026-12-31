/** La carga del bar y las recompensas de ejemplo sobre una base que ya tiene los suyos */
const { crearEntorno } = require('./entorno');
const { BAR, REWARDS, cargarBar } = require('../../../db/bar');

describe('Datos del bar', () => {
  let e;
  const contar = async (sql) => Number((await e.query(`SELECT count(*) FROM ${sql}`)).rows[0].count);

  beforeAll(async () => { e = await crearEntorno(); });
  afterAll(() => e.cerrar());

  test('conserva el número de lo que ya existe, oculta lo demás y se puede repetir', async () => {
    const nuevo = async (nombre) =>
      (await e.query("INSERT INTO productos_bar (nombre, precio, categoria) VALUES ($1, 1, 'Snacks') RETURNING id", [nombre])).rows[0].id;
    const nachos = await nuevo('NACHOS CON QUESO');
    const antiguo = await nuevo('Producto antiguo');

    await cargarBar({ query: e.query }, { retirar: true });
    const totales = await Promise.all(['producto_tamanos', 'producto_extras', 'combo_items'].map(contar));
    await cargarBar({ query: e.query }, { retirar: true });

    expect(await Promise.all(['producto_tamanos', 'producto_extras', 'combo_items'].map(contar))).toEqual(totales);
    expect(await contar('productos_bar WHERE NOT eliminado')).toBe(BAR.length);
    expect(await contar('recompensas WHERE disponible')).toBe(REWARDS.length);
    const { rows } = await e.query('SELECT id, precio::float, eliminado FROM productos_bar WHERE id = ANY($1) ORDER BY id', [[nachos, antiguo]]);
    expect(rows).toEqual([{ id: nachos, precio: 4, eliminado: false }, { id: antiguo, precio: 1, eliminado: true }]);
  });

  test('un producto con tamaños cuesta desde el más pequeño y «Noche para dos» tiene su combo', async () => {
    await cargarBar({ query: e.query });
    expect(await contar(`productos_bar p WHERE EXISTS (SELECT 1 FROM producto_tamanos t WHERE t.producto_id = p.id)
      AND p.precio <> (SELECT min(precio) FROM producto_tamanos t WHERE t.producto_id = p.id)`)).toBe(0);
    const { rows } = await e.query("SELECT p.nombre FROM promociones JOIN productos_bar p ON p.id = producto_id WHERE clave = 'noche_dos'");
    expect(rows).toEqual([{ nombre: 'Combo para dos' }]);
  });
});
