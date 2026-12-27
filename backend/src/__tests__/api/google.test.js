/** Entrar con Google, con las respuestas de Google simuladas. Ninguna petición sale a la red */
const jwt = require('jsonwebtoken');
const { crearEntorno } = require('./entorno');

describe('Entrar con Google', () => {
  let e, perfil, fallo;
  const APP = 'http://localhost:4200';

  beforeAll(async () => {
    e = await crearEntorno();
    const { passport } = require('../../modules/auth/passport');
    const google = passport._strategy('google');
    google._oauth2.getOAuthAccessToken = (codigo, params, cb) => fallo ? cb(fallo) : cb(null, 'token-de-google', null, {});
    google.userProfile = (token, cb) => cb(null, {
      id: perfil.id, displayName: perfil.nombre || 'Persona de Google',
      emails: perfil.email && [{ value: perfil.email, verified: perfil.verificado ?? true }],
      photos: [{ value: 'https://ejemplo.test/foto.png' }]
    });
  });
  beforeEach(() => { fallo = null; });
  afterAll(() => e.cerrar());

  const navegador = () => e.request.agent(e.app);
  // Va a Google y devuelve el state que Google repetirá al volver
  const ir = async (nav, consulta = '') => {
    const res = await nav.get(`/api/auth/google${consulta}`);
    expect(res.status).toBe(302);
    return new URL(res.headers.location).searchParams.get('state');
  };
  const volver = (nav, state) => nav.get('/api/auth/google/callback').query({ code: 'codigo', state });
  const completar = (nav) => nav.post('/api/auth/oauth/complete').send({});
  const entrar = async (datos, consulta) => {
    perfil = datos;
    const nav = navegador();
    const vuelta = await volver(nav, await ir(nav, consulta));
    return { nav, destino: vuelta.headers.location, vuelta };
  };
  const cuenta = async (email) => (await e.query('SELECT * FROM usuarios WHERE email = $1', [email])).rows[0];
  const login = (email, password = e.CLAVE) => e.pedir('post', '/auth/login', null, { email, password });

  test('una cuenta nueva entra sin que el token pase por la dirección, y la entrega sirve una vez', async () => {
    const { nav, destino, vuelta } = await entrar({ id: 'g-nueva', email: 'Nueva@Gmail.com' });
    expect(destino).toBe(`${APP}/auth/oauth/callback`);
    expect(vuelta.headers['set-cookie'][0]).toMatch(/HttpOnly/);
    expect(vuelta.headers['set-cookie'][0]).toMatch(/SameSite=Lax/);

    const { body } = await completar(nav);
    expect(body.data.user).toMatchObject({ email: 'nueva@gmail.com', role: 'cliente', oauthProvider: 'google', tienePassword: false });
    expect(body.data.contrasenaAnulada).toBe(false);
    const verificar = await e.request(e.app).get('/api/auth/verify').set('Authorization', `Bearer ${body.data.token}`);
    expect(verificar.status).toBe(200);

    expect((await completar(nav)).status).toBe(400);
    expect((await completar(navegador())).status).toBe(400);
  });

  test('una cuenta ya enlazada entra aunque su correo haya cambiado, y no se duplica', async () => {
    const antes = await cuenta('nueva@gmail.com');
    const { nav } = await entrar({ id: 'g-nueva', email: 'otro-correo@gmail.com', verificado: false });
    expect((await completar(nav)).body.data.user.id).toBe(antes.id);
    expect(await cuenta('otro-correo@gmail.com')).toBeUndefined();
  });

  test('enlaza una cuenta con contraseña: la anula, cierra sus sesiones y conserva sus datos', async () => {
    await e.crearOrden('cliente');
    const PasswordReset = require('../../modules/auth/password-reset.repository');
    const enlace = await PasswordReset.createToken('cliente@cine.test');

    const { nav } = await entrar({ id: 'g-cliente', email: 'Cliente@cine.test' });
    const { body } = await completar(nav);
    expect(body.data).toMatchObject({ contrasenaAnulada: true, user: { id: e.usuarios.cliente.id, nombre: 'Usuario cliente' } });

    expect((await login('cliente@cine.test')).status).toBe(401);
    expect((await e.pedir('get', '/orders', 'cliente')).status).toBe(401);
    expect((await e.pedir('get', `/auth/validate-reset-token/${enlace.token}`)).status).not.toBe(200);
    const ordenes = await e.request(e.app).get('/api/orders').set('Authorization', `Bearer ${body.data.token}`);
    expect(ordenes.body.data).toHaveLength(1);

    // La segunda vez ya no hay nada que avisar
    const otra = await entrar({ id: 'g-cliente', email: 'cliente@cine.test' });
    expect((await completar(otra.nav)).body.data.contrasenaAnulada).toBe(false);
  });

  test('después puede crear una contraseña y usar las dos formas de entrar', async () => {
    const PasswordReset = require('../../modules/auth/password-reset.repository');
    const { token } = await PasswordReset.createToken('cliente@cine.test');
    await e.pedir('post', '/auth/reset-password', null, { token, newPassword: 'clave-elegida', confirmPassword: 'clave-elegida' });
    const { nav } = await entrar({ id: 'g-cliente', email: 'cliente@cine.test' });
    expect((await completar(nav)).body.data.user.tienePassword).toBe(true);
    expect((await login('cliente@cine.test', 'clave-elegida')).status).toBe(200);
  });

  test('con el correo sin verificar no enlaza ni crea', async () => {
    const uno = await entrar({ id: 'g-falsa', email: 'otro@cine.test', verificado: false });
    expect(uno.destino).toBe(`${APP}/login?error=correo_sin_verificar`);
    expect((await completar(uno.nav)).status).toBe(400);
    expect((await login('otro@cine.test')).status).toBe(200);
    expect((await entrar({ id: 'g-falsa', email: 'inventado@cine.test', verificado: false })).destino).toContain('correo_sin_verificar');
    expect((await entrar({ id: 'g-falsa' })).destino).toContain('correo_sin_verificar');
    expect(await cuenta('inventado@cine.test')).toBeUndefined();
  });

  test('una cuenta desactivada no entra ni se enlaza', async () => {
    await e.pedir('patch', `/users/${e.usuarios.temporal.id}/status`, 'admin', { activo: false });
    expect((await entrar({ id: 'g-temporal', email: 'temporal@cine.test' })).destino).toBe(`${APP}/login?error=cuenta_inactiva`);
    expect((await cuenta('temporal@cine.test')).oauth_provider_id).toBeNull();

    const { id } = await cuenta('nueva@gmail.com');
    await e.pedir('patch', `/users/${id}/status`, 'admin', { activo: false });
    expect((await entrar({ id: 'g-nueva', email: 'nueva@gmail.com' })).destino).toBe(`${APP}/login?error=cuenta_inactiva`);
  });

  test('un correo enlazado con otro usuario de Google no se vuelve a enlazar', async () => {
    expect((await entrar({ id: 'g-distinta', email: 'cliente@cine.test' })).destino).toBe(`${APP}/login?error=otra_cuenta_google`);
  });

  test('sin el state del mismo navegador, la respuesta no vale', async () => {
    perfil = { id: 'g-intruso', email: 'intruso@gmail.com' };
    const ajeno = await ir(navegador());
    const victima = navegador();
    expect((await volver(victima, ajeno)).headers.location).toBe(`${APP}/login?error=oauth_failed`);
    await ir(victima);
    expect((await volver(victima, ajeno)).headers.location).toBe(`${APP}/login?error=oauth_failed`);
    expect((await victima.get('/api/auth/google/callback?code=codigo')).headers.location).toBe(`${APP}/login?error=oauth_failed`);
    expect((await completar(victima)).status).toBe(400);
    expect(await cuenta('intruso@gmail.com')).toBeUndefined();
  });

  test('cancelar o fallar vuelve al login de la app con el motivo', async () => {
    const silencio = jest.spyOn(console, 'error').mockImplementation(() => {});
    const nav = navegador();
    const cancelar = await nav.get('/api/auth/google/callback').query({ error: 'access_denied', state: await ir(nav) });
    expect(cancelar.headers.location).toBe(`${APP}/login?error=access_denied`);
    fallo = new Error('Google no responde');
    expect((await entrar({ id: 'g-x', email: 'x@gmail.com' })).destino).toBe(`${APP}/login?error=oauth_error`);
    silencio.mockRestore();
  });

  test('recordarme también vale con Google', async () => {
    const duracion = async (consulta) => {
      const { nav } = await entrar({ id: 'g-cliente', email: 'cliente@cine.test' }, consulta);
      const { exp, iat } = jwt.decode((await completar(nav)).body.data.token);
      return (exp - iat) / 3600;
    };
    expect(await duracion('')).toBe(12);
    expect(await duracion('?recordar=1')).toBe(30 * 24);
  });

  test('al cambiar el correo se quita el vínculo: el Google anterior deja de abrir la cuenta', async () => {
    const antes = await cuenta('cliente@cine.test');
    const pendiente = await entrar({ id: 'g-cliente', email: 'cliente@cine.test' });
    const { nav } = await entrar({ id: 'g-cliente', email: 'cliente@cine.test' });
    const { token } = (await completar(nav)).body.data;
    const cambio = await e.request(e.app).put(`/api/users/${antes.id}`).set('Authorization', `Bearer ${token}`)
      .send({ email: 'victima@cine.test', passwordActual: 'clave-elegida' });
    expect(cambio.status).toBe(200);
    expect(await cuenta('victima@cine.test')).toMatchObject({ id: antes.id, oauth_provider: null, oauth_provider_id: null });

    // Una entrada a medias tampoco vale, y el mismo Google abre ahora una cuenta distinta
    expect((await completar(pendiente.nav)).status).toBe(400);
    const otra = await entrar({ id: 'g-cliente', email: 'cliente@cine.test' });
    expect((await completar(otra.nav)).body.data.user.id).not.toBe(antes.id);
  });
});
