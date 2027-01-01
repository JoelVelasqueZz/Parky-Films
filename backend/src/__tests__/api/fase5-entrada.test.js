/** Aceptación: la entrada con QR y el rol empleado */
const { crearCine } = require('./fase5');

describe('Validar la entrada', () => {
  let c;
  beforeAll(async () => {
    c = await crearCine();
    await c.hacerEmpleado();
  });
  afterAll(() => c.cerrar());

  const validar = async (codigo, usuario = 'temporal') => (await c.pedir('post', '/tickets/validate', usuario, { codigo })).body.data;

  /** Compra para una función lejana y después la acerca: así se prueba cualquier hora */
  const entrada = async (minutos, lista = ['A1', 'A2:nino']) => {
    const funcionId = await c.crearFuncion();
    const { ordenId } = await c.comprar('cliente', { funcionId, lista });
    const { codigoEntrada } = await c.detalle('cliente', ordenId);
    await c.mover(funcionId, minutos);
    return { codigo: codigoEntrada, ordenId, funcionId };
  };

  test('pasa dentro de la ventana y dice cuántas personas y qué tipos, sin datos personales', async () => {
    const { codigo } = await entrada(30);
    const resultado = await validar(`PF-T1:${codigo}`);
    expect(resultado).toMatchObject({ resultado: 'valida', personas: 2, tipos: { adulto: 1, nino: 1 } });
    expect(resultado.funcion).toMatchObject({ clasificacion: 'TP' });
    expect(resultado.asientos.sort()).toEqual(['A1', 'A2']);
    expect(JSON.stringify(resultado)).not.toMatch(/ana@cine\.test|Ana Prueba|Usuario cliente|cliente@cine\.test/);
  });

  test('cada tarifa lleva el mismo nombre con que se compró: la web y la app lo buscan así', async () => {
    const { codigo } = await entrada(30, ['A1', 'A2:nino', 'A3:tercera_edad', 'A4:discapacidad']);
    expect((await validar(codigo)).tipos).toEqual({ adulto: 1, nino: 1, tercera_edad: 1, discapacidad: 1 });
  });

  test('solo una vez: la segunda lectura dice cuándo se usó', async () => {
    const { codigo } = await entrada(30);
    await validar(codigo);
    const segunda = await validar(codigo);
    expect(segunda.resultado).toBe('ya_usada');
    expect(Date.parse(segunda.usadaEn)).not.toBeNaN();
  });

  test('dos empleados a la vez: pasa uno solo', async () => {
    const { codigo } = await entrada(30);
    const resultados = await Promise.all(Array.from({ length: 6 }, () => validar(codigo)));
    expect(resultados.filter((r) => r.resultado === 'valida')).toHaveLength(1);
    expect(resultados.filter((r) => r.resultado === 'ya_usada')).toHaveLength(5);
  });

  test('a 61 minutos es temprano y no la gasta; a 60 pasa', async () => {
    const { codigo, funcionId } = await entrada(61);
    expect((await validar(codigo)).resultado).toBe('temprano');
    await c.mover(funcionId, 60);
    expect((await validar(codigo)).resultado).toBe('valida');
  });

  test('empezada todavía pasa; terminada ya no', async () => {
    const empezada = await entrada(-100); // dura 120 minutos
    expect((await validar(empezada.codigo)).resultado).toBe('valida');
    const terminada = await entrada(-121);
    expect((await validar(terminada.codigo)).resultado).toBe('terminada');
  });

  test('una compra cancelada y un código inventado se distinguen', async () => {
    const { codigo, ordenId, funcionId } = await entrada(3000);
    await c.pedir('post', `/orders/${ordenId}/cancel`, 'cliente', {});
    await c.mover(funcionId, 30);
    expect((await validar(codigo)).resultado).toBe('cancelada');
    expect((await validar('ZZZZZZZZZZ')).resultado).toBe('falsa');
    expect((await validar("'; DROP TABLE ordenes; --")).resultado).toBe('falsa');
  });

  test('solo un empleado o un administrador valida', async () => {
    const { codigo } = await entrada(30);
    expect((await c.pedir('post', '/tickets/validate', undefined, { codigo })).status).toBe(401);
    expect((await c.pedir('post', '/tickets/validate', 'cliente', { codigo })).status).toBe(403);
    expect((await validar(codigo, 'admin')).resultado).toBe('valida');
  });

  test('el empleado ve las funciones de hoy con cuántos entraron', async () => {
    const { codigo, funcionId } = await entrada(1);
    await validar(codigo);
    const { status, body } = await c.pedir('get', '/tickets/today', 'temporal');
    expect(status).toBe(200);
    const funcion = body.data.find((f) => f.id === funcionId);
    if (funcion) expect(funcion).toMatchObject({ vendidas: 2, ingresadas: 2 });
  });

  test('con la entrada usada ya no se cancela la compra', async () => {
    const { codigo, ordenId, funcionId } = await entrada(3000);
    await c.mover(funcionId, 59);
    await validar(codigo);
    await c.mover(funcionId, 3000);
    const { status, body } = await c.pedir('post', `/orders/${ordenId}/cancel`, 'cliente', {});
    expect(status).toBe(409);
    expect(body.code).toBe('TICKET_USED');
  });

  test('quitar el rol corta el acceso en la siguiente petición', async () => {
    await c.pedir('put', `/users/${c.usuarios.temporal.id}`, 'admin', { role: 'cliente' });
    expect((await c.pedir('post', '/tickets/validate', 'temporal', { codigo: 'ZZZZZZZZZZ' })).status).toBe(403);
    await c.hacerEmpleado();
  });

  test('un empleado no entra al panel ni se cambia el rol', async () => {
    expect((await c.pedir('get', '/users', 'temporal')).status).toBe(403);
    expect((await c.pedir('get', '/admin/stats', 'temporal')).status).toBe(403);
    expect((await c.pedir('put', `/users/${c.usuarios.temporal.id}`, 'temporal', { role: 'admin' })).status).toBe(403);
  });
});
