/** Sesiones: se cierran desde el servidor, vencen y no dependen de lo que guarde el navegador */
const jwt = require('jsonwebtoken');
const { crearEntorno } = require('./entorno');

describe('Sesiones', () => {
  let e;
  beforeAll(async () => { e = await crearEntorno(); });
  afterAll(() => e.cerrar());

  const con = (token, metodo = 'get', ruta = '/auth/verify') =>
    e.request(e.app)[metodo](`/api${ruta}`).set('Authorization', `Bearer ${token}`);
  const vive = async (token) => (await con(token)).status === 200;
  const entrar = async (quien, extra = {}, password = e.CLAVE) =>
    (await e.pedir('post', '/auth/login', null, { email: `${quien}@cine.test`, password, ...extra })).body.data.token;
  const sesion = (token) => jwt.decode(token).sesion;
  const atrasar = (token, columna, intervalo) =>
    e.query(`UPDATE sesiones SET ${columna} = ${columna} - $2::interval WHERE id = $1`, [sesion(token), intervalo]);

  test('salir deja sin efecto ese token y conserva las otras sesiones', async () => {
    const [uno, dos] = [await entrar('cliente'), await entrar('cliente')];
    expect((await con(uno, 'post', '/auth/logout')).status).toBe(200);
    const res = await con(uno);
    expect(res.status).toBe(401);
    expect(res.body.code).toBe('SESSION_CLOSED');
    expect(await vive(dos)).toBe(true);
  });

  test('el token solo lleva identificadores', async () => {
    expect(Object.keys(jwt.decode(await entrar('cliente'))).sort()).toEqual(['aud', 'exp', 'iat', 'id', 'iss', 'sesion']);
  });

  test('sin recordar: vence a las 2 horas sin actividad y a las 12 horas aunque se use', async () => {
    const inactiva = await entrar('cliente');
    await atrasar(inactiva, 'ultima_actividad', '1 hour 59 minutes');
    expect(await vive(inactiva)).toBe(true);
    // La petición anterior renovó la actividad
    await atrasar(inactiva, 'ultima_actividad', '1 hour 59 minutes');
    expect(await vive(inactiva)).toBe(true);
    await atrasar(inactiva, 'ultima_actividad', '2 hours 1 minute');
    expect(await vive(inactiva)).toBe(false);

    const larga = await entrar('cliente');
    await atrasar(larga, 'expira', '11 hours 59 minutes');
    expect(await vive(larga)).toBe(true);
    await atrasar(larga, 'expira', '1 minute');
    expect(await vive(larga)).toBe(false);
  });

  test('con recordar: dura 30 días aunque no se use', async () => {
    const token = await entrar('cliente', { recordar: true });
    const { exp, iat } = jwt.decode(token);
    expect(exp - iat).toBe(30 * 24 * 60 * 60);
    await atrasar(token, 'ultima_actividad', '29 days');
    await atrasar(token, 'expira', '29 days');
    expect(await vive(token)).toBe(true);
    await atrasar(token, 'expira', '1 day');
    expect(await vive(token)).toBe(false);
  });

  test('un token firmado sin sesión, o con la sesión de otra persona, no sirve', async () => {
    const firmar = (datos) => jwt.sign(datos, process.env.JWT_SECRET, { issuer: 'parkyfilms-api', audience: 'parkyfilms-app' });
    const ajena = sesion(await entrar('cliente'));
    expect((await con(firmar({ id: e.usuarios.admin.id }))).status).toBe(401);
    expect((await con(firmar({ id: e.usuarios.admin.id, sesion: ajena }))).status).toBe(401);
    expect((await con('no-es-un-token')).status).toBe(401);
  });

  test('cambiar la contraseña cierra las demás sesiones y conserva la actual', async () => {
    const [actual, otra] = [await entrar('otro', { recordar: true }), await entrar('otro')];
    const cuerpo = { currentPassword: e.CLAVE, newPassword: 'clave-cambiada', confirmNewPassword: 'clave-cambiada' };
    expect((await con(actual, 'put', '/auth/change-password').send(cuerpo)).status).toBe(200);
    expect(await vive(actual)).toBe(true);
    expect(await vive(otra)).toBe(false);
    expect((await e.pedir('post', '/auth/login', null, { email: 'otro@cine.test', password: e.CLAVE })).status).toBe(401);
    expect(await vive(await entrar('otro', {}, 'clave-cambiada'))).toBe(true);
  });

  test('no se abre una sesión si la contraseña cambió mientras se comprobaba', async () => {
    const sessions = require('../../modules/auth/sessions.service');
    expect(await sessions.open(e.usuarios.cliente.id, { passwordHash: 'la-anterior' })).toBeNull();
  });

  test('recuperar la contraseña cierra todas las sesiones', async () => {
    const resets = require('../../modules/auth/password-reset.service');
    const abiertas = [await entrar('admin2'), await entrar('admin2', { recordar: true })];
    const { token } = await resets.createToken('admin2@cine.test');
    const cuerpo = { token, newPassword: 'clave-recuperada', confirmPassword: 'clave-recuperada' };
    expect((await e.pedir('post', '/auth/reset-password', null, cuerpo)).status).toBe(200);
    for (const abierta of abiertas) expect(await vive(abierta)).toBe(false);
  });

  test('si la base falla, responde 500 y no da la sesión por terminada', async () => {
    const sessions = require('../../modules/auth/sessions.service');
    const espias = [jest.spyOn(sessions, 'findUser').mockRejectedValue(new Error('sin conexión')), jest.spyOn(console, 'error').mockImplementation(() => {})];
    expect((await e.pedir('get', '/auth/verify', 'cliente')).status).toBe(500);
    espias.forEach((espia) => espia.mockRestore());
  });

  test('verificar devuelve los datos de la cuenta y nunca el hash', async () => {
    const { body } = await e.pedir('get', '/auth/verify', 'cliente');
    expect(body.data.user).toMatchObject({ email: 'cliente@cine.test', role: 'cliente', tienePassword: true, oauthProvider: null });
    expect(body.data.user.fechaRegistro).toBeTruthy();
    expect(JSON.stringify(body)).not.toContain('$2');
  });

  test('un cambio de contraseña o de correo a medias no pisa una recuperación', async () => {
    const users = require('../../modules/users/users.repository');
    const accounts = require('../../modules/users/users.service');
    const resets = require('../../modules/auth/password-reset.service');
    const { id, passwordHash: comprobado } = await users.findByEmail('temporal@cine.test');
    const { token } = await resets.createToken('temporal@cine.test');
    await resets.consumeToken(token, 'clave-del-dueno');

    expect(await accounts.replacePassword(id, 'clave-del-intruso', { previousHash: comprobado, currentSession: null })).toBe(false);
    await expect(accounts.apply(id, { email: 'intruso@cine.test' }, { passwordHash: comprobado })).rejects.toMatchObject({ status: 409 });
    expect(await vive(await entrar('temporal', {}, 'clave-del-dueno'))).toBe(true);
  });
});
