/** Entregar una recompensa: una sola vez, y sabiendo cuál es */
const { crearEntorno } = require('./entorno');

describe('Entregar una recompensa', () => {
  let e;
  beforeAll(async () => {
    e = await crearEntorno();
  });
  afterAll(() => e.cerrar());

  const usar = (codigo, usuario = 'empleado') => e.pedir('patch', `/rewards/use/${codigo}`, usuario);

  test('dice qué recompensa es, y después cuándo se entregó', async () => {
    const codigo = await e.crearCanje('cliente', 'CANJE001');
    const { status, body } = await usar('canje001');
    expect(status).toBe(200);
    expect(body.data).toMatchObject({ codigoCanje: codigo, recompensa: 'Combo' });
    const otra = await usar(codigo);
    expect(otra.body.code).toBe('CODE_USED');
    expect(otra.body.error).toMatch(/^«Combo» ya se entregó el \d+ de \w+ a las \d{2}:\d{2}$/);
    // Quien lo canjeó lee lo de siempre
    expect((await usar(codigo, 'cliente')).body.error).toBe('Este código ya fue utilizado');
  });

  test('cuatro lecturas a la vez entregan una', async () => {
    const codigo = await e.crearCanje('cliente', 'CANJE002');
    const estados = (await Promise.all(['empleado', 'admin', 'empleado', 'admin'].map((quien) => usar(codigo, quien)))).map((r) => r.status);
    expect(estados.sort()).toEqual([200, 400, 400, 400]);
  });

  test('vencido, inexistente o de otra persona no se entrega', async () => {
    const codigo = await e.crearCanje('cliente', 'CANJE003');
    await e.query("UPDATE canjes_recompensas SET fecha_expiracion = now() - interval '1 minute' WHERE codigo_canje = $1", [codigo]);
    expect((await usar(codigo)).body.code).toBe('CODE_EXPIRED');
    expect((await usar('NOEXISTE')).body.code).toBe('CODE_NOT_FOUND');
    expect((await usar(await e.crearCanje('cliente', 'CANJE004'), 'otro')).body.code).toBe('CODE_NOT_FOUND');
  });

  test('quien canjeó recibe el QR solo mientras el código sirve', async () => {
    const mio = async (codigo) => (await e.pedir('get', '/rewards/my/redemptions', 'cliente')).body.data.find((c) => c.codigo === codigo);
    const codigo = await e.crearCanje('cliente', 'CANJE005');
    expect((await mio(codigo)).codigoQr).toMatch(/^data:image\/png;base64,/);
    await usar(codigo);
    expect((await mio(codigo)).codigoQr).toBeNull();
    const vencido = await e.crearCanje('cliente', 'CANJE006');
    await e.query("UPDATE canjes_recompensas SET fecha_expiracion = now() - interval '1 minute' WHERE codigo_canje = $1", [vencido]);
    expect((await mio(vencido)).codigoQr).toBeNull();
  });
});
