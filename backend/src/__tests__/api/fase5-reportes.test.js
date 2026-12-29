/** Aceptación: la ocupación de cada función coincide con lo que de verdad se vendió */
const { crearCine } = require('./fase5');

describe('Ocupación', () => {
  let c;
  beforeAll(async () => {
    c = await crearCine();
  });
  afterAll(() => c.cerrar());

  const ocupacion = async (usuario = 'admin') => c.pedir('get', '/reports/ocupacion', usuario);
  const de = async (funcionId) => (await ocupacion()).body.data.funciones.find((f) => f.funcionId === funcionId);

  test('cuenta las entradas vendidas y deja de contarlas al cancelar la compra', async () => {
    const funcionId = await c.crearFuncion();
    expect(await de(funcionId)).toMatchObject({ vendidas: 0, porcentaje: 0, ingresos: 0 });

    const { ordenId } = await c.comprar('cliente', { funcionId, lista: ['A1', 'A2'] });
    await c.comprar('otro', { funcionId, lista: ['A3'] });
    const antes = await de(funcionId);
    expect(antes).toMatchObject({ vendidas: 3, ingresos: 15 });
    expect(antes.porcentaje).toBeCloseTo((3 * 100) / antes.capacidad, 1);

    const { reembolso } = (await c.pedir('get', `/orders/${ordenId}/cancellation`, 'cliente')).body.data;
    expect((await c.pedir('post', `/orders/${ordenId}/cancel`, 'cliente', { reembolsoEsperado: reembolso })).status).toBe(200);
    expect(await de(funcionId)).toMatchObject({ vendidas: 1, ingresos: 5 });
  });

  test('solo la ve el admin y rechaza fechas inventadas', async () => {
    expect((await ocupacion('cliente')).status).toBe(403);
    expect((await c.pedir('get', '/reports/ocupacion?fechaInicio=2026-02-30', 'admin')).status).toBe(400);
  });
});
