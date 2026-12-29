/** Cuentas: datos, rol y estado, con efecto inmediato en las sesiones abiertas */
const { crearEntorno } = require('./entorno');

describe('Usuarios', () => {
  let e;
  beforeAll(async () => { e = await crearEntorno(); });
  afterAll(() => e.cerrar());

  const id = (quien) => e.usuarios[quien].id;
  const estado = (quien, activo, como = 'admin') => e.pedir('patch', `/users/${id(quien)}/status`, como, { activo });
  const editar = (quien, datos, como = 'admin') => e.pedir('put', `/users/${id(quien)}`, como, datos);
  const entrar = (email, password = e.CLAVE) => e.pedir('post', '/auth/login', null, { email, password });
  const registrar = (email) => e.pedir('post', '/auth/register', null,
    { nombre: 'Persona Nueva', email, password: 'clave-nueva', confirmarPassword: 'clave-nueva', aceptaTerminos: true, mayorDe15: true });
  const admins = async () => (await e.query("SELECT id FROM usuarios WHERE role = 'admin' AND is_active")).rowCount;

  test('desactivar cierra las sesiones; reactivar no las revive, pero deja entrar', async () => {
    expect((await e.pedir('get', '/orders', 'temporal')).status).toBe(200);
    expect((await estado('temporal', false)).body.data.isActive).toBe(false);
    expect((await e.pedir('get', '/orders', 'temporal')).status).toBe(401);
    expect((await entrar('temporal@cine.test')).status).toBe(401);

    // El panel la sigue viendo, el registro no la reactiva y no revela que está desactivada
    const lista = (await e.pedir('get', '/users', 'admin')).body.data;
    expect(lista.find((u) => u.id === id('temporal')).isActive).toBe(false);
    expect(JSON.stringify(lista)).not.toContain('password_hash');
    const registro = await registrar('Temporal@cine.test');
    expect([registro.status, registro.body.error]).toEqual([409, 'Ese correo no está disponible']);

    expect((await estado('temporal', true)).status).toBe(200);
    expect((await e.pedir('get', '/orders', 'temporal')).status).toBe(401);
    expect((await entrar('temporal@cine.test')).status).toBe(200);
  });

  test('repetir la misma orden no cambia el estado', async () => {
    await estado('temporal', false);
    expect((await estado('temporal', false)).body.data.isActive).toBe(false);
    await estado('temporal', true);
    expect((await e.pedir('patch', `/users/${id('temporal')}/status`, 'admin', {})).status).toBe(400);
  });

  test('un enlace de recuperación no sirve tras desactivar la cuenta ni tras cambiar su correo', async () => {
    const resets = require('../../modules/auth/password-reset.service');
    const usar = async (token) => (await e.pedir('post', '/auth/reset-password', null,
      { token, newPassword: 'clave-robada', confirmPassword: 'clave-robada' })).status;

    const uno = await resets.createToken('temporal@cine.test');
    await estado('temporal', false);
    await estado('temporal', true);
    expect(await usar(uno.token)).toBe(400);

    const dos = await resets.createToken('temporal@cine.test');
    expect((await editar('temporal', { email: 'temporal2@cine.test' })).status).toBe(200);
    expect(await usar(dos.token)).toBe(400);
    expect((await entrar('temporal2@cine.test')).status).toBe(200);
  });

  test('ascender a un cliente vale en su siguiente petición, sin volver a entrar', async () => {
    expect((await e.pedir('get', '/users', 'otro')).status).toBe(403);
    expect((await editar('otro', { role: 'admin' })).status).toBe(200);
    expect((await e.pedir('get', '/users', 'otro')).status).toBe(200);
    expect((await e.pedir('get', '/auth/verify', 'otro')).body.data.user.role).toBe('admin');
    expect((await editar('otro', { role: 'cliente' })).status).toBe(200);
  });

  test('el administrador edita nombre, correo y rol; el correo queda en minúsculas', async () => {
    const res = await editar('otro', { nombre: '  Otra Persona ', email: 'OTRO@Empresa.ec' });
    expect(res.body.data).toMatchObject({ nombre: 'Otra Persona', email: 'otro@empresa.ec', role: 'cliente' });
    expect(res.body.data.password_hash).toBeUndefined();
    expect((await entrar('Otro@empresa.ec')).status).toBe(200);
  });

  test.each([
    ['correo sin formato', { email: 'no-es-un-correo' }], ['correo vacío', { email: '' }], ['nombre vacío', { nombre: '  ' }],
    ['rol desconocido', { role: 'dueño' }], ['nombre muy largo', { nombre: 'a'.repeat(256) }], ['correo que no es texto', { email: { a: 1 } }]
  ])('rechaza %s', async (_, datos) => {
    const res = await editar('otro', datos);
    expect(res.status).toBe(400);
    expect(res.body.fields[0].message).toBeTruthy();
  });

  test('un correo de otra cuenta no está disponible, aunque cambien las mayúsculas', async () => {
    expect((await editar('otro', { email: 'CLIENTE@cine.test' })).status).toBe(409);
    expect((await registrar('CLIENTE@cine.test')).status).toBe(409);
  });

  test('una cuenta antigua con mayúsculas en el correo puede entrar', async () => {
    await e.query("UPDATE usuarios SET email = 'Cliente@Cine.test' WHERE id = $1", [id('cliente')]);
    expect((await entrar('cliente@cine.test')).status).toBe(200);
    // Guardar el perfil sin tocar el correo no pide la contraseña
    expect((await editar('cliente', { nombre: 'Cliente', email: 'Cliente@Cine.test' }, 'cliente')).status).toBe(200);
    await e.query("UPDATE usuarios SET email = 'cliente@cine.test' WHERE id = $1", [id('cliente')]);
  });

  test('cambiar el propio correo pide la contraseña actual', async () => {
    const email = 'nuevo@cine.test';
    expect((await editar('cliente', { email }, 'cliente')).status).toBe(401);
    expect((await editar('cliente', { email, passwordActual: 'mala' }, 'cliente')).status).toBe(401);
    expect((await editar('cliente', { email, passwordActual: e.CLAVE }, 'cliente')).status).toBe(200);
    expect((await editar('cliente', { role: 'admin' }, 'cliente')).status).toBe(403);
  });

  test('probar contraseñas al cambiar el correo tiene el mismo límite que cambiarla', async () => {
    const intento = () => editar('cliente', { email: 'x@cine.test', passwordActual: 'mala' }, 'cliente');
    const respuestas = [];
    for (let i = 0; i < 6; i++) respuestas.push((await intento()).status);
    expect(respuestas.at(-1)).toBe(429);
    expect((await editar('cliente', { nombre: 'Sin contraseña' }, 'cliente')).status).toBe(200);
  });

  test('siempre queda un administrador activo, también con dos peticiones a la vez', async () => {
    expect((await estado('admin', false)).status).toBe(400);

    // Los dos administradores se quitan el uno al otro: solo uno lo consigue
    const respuestas = await Promise.all([
      editar('admin2', { role: 'cliente' }, 'admin'), estado('admin', false, 'admin2')]);
    expect(await admins()).toBe(1);
    expect(respuestas.filter((r) => r.status === 200)).toHaveLength(1);

    // El que queda no puede dejar de serlo
    const queda = (await e.query("SELECT id FROM usuarios WHERE role = 'admin' AND is_active")).rows[0].id;
    const quien = queda === id('admin') ? 'admin' : 'admin2';
    const res = await editar(quien, { role: 'cliente' }, quien);
    expect([res.status, res.body.error]).toEqual([409, 'Debe quedar al menos un administrador activo']);
    expect(await admins()).toBe(1);
  });
});
