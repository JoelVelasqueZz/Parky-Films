/** Aceptación: niveles por visitas y regalo de cumpleaños */
const { crearCine } = require('./fase5');

describe('Niveles', () => {
  let c;
  beforeAll(async () => {
    c = await crearCine();
  });
  afterAll(() => c.cerrar());

  const nivel = async (usuario = 'cliente') => (await c.pedir('get', '/account/level', usuario)).body.data;

  /** Compra y lleva la función a `minutos` de ahora (negativo: ya pasó) */
  const visita = async (usuario, minutos) => {
    const funcionId = await c.crearFuncion();
    const compra = await c.comprar(usuario, { funcionId });
    await c.mover(funcionId, minutos);
    return compra;
  };

  test('cuenta un día, solo compras pagadas y funciones ya empezadas', async () => {
    expect(await nivel()).toMatchObject({ nivel: null, visitas: 0 });
    await visita('cliente', -3 * 24 * 60);
    await visita('cliente', -3 * 24 * 60 + 5); // el mismo día
    await visita('cliente', 3000); // todavía no empieza
    const anulada = await visita('cliente', 3000);
    await c.pedir('post', `/orders/${anulada.ordenId}/cancel`, 'cliente', {});
    expect(await nivel()).toMatchObject({ nivel: 'extra', visitas: 1, siguiente: { nivel: 'reparto', faltan: 5 } });
  });

  test('el regalo de cumpleaños sale una vez al año, aunque cambie la fecha', async () => {
    const cumple = async (dias) =>
      c.pedir('put', '/account', 'cliente', {
        fechaNacimiento: (await c.dato("SELECT (CURRENT_DATE - INTERVAL '20 years' + make_interval(days => $1))::date::text AS d", [dias])).d
      });
    await cumple(0);
    // Desde la revisión, la fecha debe llevar 30 días guardada
    const envejecer = () => c.query("UPDATE usuarios SET fecha_nacimiento_desde = now() - INTERVAL '31 days' WHERE id = $1", [c.usuarios.cliente.id]);
    await envejecer();
    const antes = await c.saldo('cliente');
    await nivel();
    await nivel();
    expect(await c.saldo('cliente')).toBe(antes + 100);
    await cumple(1);
    await cumple(0);
    await envejecer();
    await nivel();
    expect(await c.saldo('cliente')).toBe(antes + 100);
  });

  test('sin visitas no hay regalo', async () => {
    const hoy = await c.dato("SELECT (CURRENT_DATE - INTERVAL '20 years')::date::text AS d");
    await c.pedir('put', '/account', 'otro', { fechaNacimiento: hoy.d });
    const antes = await c.saldo('otro');
    await nivel('otro');
    expect(await c.saldo('otro')).toBe(antes);
  });
});
