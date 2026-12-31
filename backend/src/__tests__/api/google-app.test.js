/**
 * Entrar con Google desde la app: el teléfono recibe de Google un token firmado y la API lo comprueba.
 * Aquí lo firma una clave propia y solo se simula de dónde salen las claves públicas: la firma, el
 * destinatario y el vencimiento se comprueban de verdad.
 */
const { generateKeyPairSync } = require('crypto');
const jwt = require('jsonwebtoken');
const { OAuth2Client } = require('google-auth-library');
const { crearEntorno } = require('./entorno');

const claves = () =>
  generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' }
  });

describe('Entrar con Google desde la app', () => {
  const google = claves();
  let e;

  beforeAll(async () => {
    e = await crearEntorno();
    jest.spyOn(OAuth2Client.prototype, 'getFederatedSignonCertsAsync').mockResolvedValue({ certs: { uno: google.publicKey }, format: 'PEM' });
  });
  afterAll(() => e.cerrar());

  const pedirNonce = async () => (await e.pedir('post', '/auth/google/nonce')).body.data;
  const firmar = (datos, { privateKey = google.privateKey, keyid = 'uno' } = {}) => {
    const ahora = Math.floor(Date.now() / 1000);
    return jwt.sign(
      {
        iss: 'https://accounts.google.com', aud: 'google-de-prueba', sub: 'app-1', email: 'app@gmail.com', email_verified: true,
        name: 'Persona App', iat: ahora, exp: ahora + 3600, ...datos
      },
      privateKey,
      { algorithm: 'RS256', keyid }
    );
  };
  const entrar = (idToken) => e.pedir('post', '/auth/google/token', null, { idToken });
  const cuenta = async (email) => (await e.query('SELECT * FROM usuarios WHERE email = $1', [email])).rows[0];

  test('entrega el valor de un solo uso y el identificador público de Google', async () => {
    const uno = await pedirNonce();
    expect(uno.clientId).toBe('google-de-prueba');
    expect(uno.nonce.length).toBeGreaterThanOrEqual(32);
    expect((await pedirNonce()).nonce).not.toBe(uno.nonce);
  });

  test('una cuenta nueva entra y queda recordada 30 días', async () => {
    const { nonce } = await pedirNonce();
    const { status, body } = await entrar(firmar({ nonce }));
    expect(status).toBe(200);
    expect(body.data).toMatchObject({ contrasenaAnulada: false, user: { email: 'app@gmail.com', nombre: 'Persona App', oauthProvider: 'google' } });
    const { exp, iat } = jwt.decode(body.data.token);
    expect((exp - iat) / 3600).toBe(30 * 24);
    const verificar = await e.request(e.app).get('/api/auth/verify').set('Authorization', `Bearer ${body.data.token}`);
    expect(verificar.status).toBe(200);
  });

  test('el mismo valor no sirve dos veces, y uno inventado tampoco', async () => {
    const { nonce } = await pedirNonce();
    const token = firmar({ nonce });
    expect((await entrar(token)).status).toBe(200);
    for (const otra of [token, firmar({ nonce: 'inventado' }), firmar({})]) {
      const { status, body } = await entrar(otra);
      expect(status).toBe(400);
      expect(body.code).toBe('OAUTH_FAILED');
    }
  });

  test('dos envíos a la vez del mismo token abren una sola sesión', async () => {
    const { nonce } = await pedirNonce();
    const token = firmar({ nonce });
    const estados = (await Promise.all([entrar(token), entrar(token)])).map((r) => r.status).sort();
    expect(estados).toEqual([200, 400]);
  });

  test('rechaza lo que no firmó Google, lo vencido, lo de otra app y lo que no es un token', async () => {
    const vencido = Math.floor(Date.now() / 1000) - 3600;
    const intentos = {
      'otra firma': (nonce) => firmar({ nonce, email: 'falso@gmail.com', sub: 'x' }, { privateKey: claves().privateKey }),
      'clave desconocida': (nonce) => firmar({ nonce, email: 'falso@gmail.com', sub: 'x' }, { keyid: 'dos' }),
      vencido: (nonce) => firmar({ nonce, email: 'falso@gmail.com', sub: 'x', iat: vencido - 3600, exp: vencido }),
      'otra app': (nonce) => firmar({ nonce, email: 'falso@gmail.com', sub: 'x', aud: 'otra-app' }),
      'otro emisor': (nonce) => firmar({ nonce, email: 'falso@gmail.com', sub: 'x', iss: 'https://ejemplo.test' }),
      'sin firma': (nonce) => jwt.sign({ nonce, email: 'falso@gmail.com', sub: 'x', aud: 'google-de-prueba', iss: 'accounts.google.com' }, '', { algorithm: 'none' }),
      texto: () => 'no-es-un-token',
      nada: () => undefined,
      objeto: () => ({ $ne: null })
    };
    const silencio = jest.spyOn(console, 'error').mockImplementation(() => {});
    for (const [nombre, crear] of Object.entries(intentos)) {
      const { status, body } = await entrar(crear((await pedirNonce()).nonce));
      expect([nombre, status, body.code]).toEqual([nombre, 400, 'OAUTH_FAILED']);
    }
    silencio.mockRestore();
    expect(await cuenta('falso@gmail.com')).toBeUndefined();
  });

  test('el valor vence a los 5 minutos', async () => {
    const { nonce } = await pedirNonce();
    const token = firmar({ nonce });
    const ahora = Date.now();
    const reloj = jest.spyOn(Date, 'now').mockReturnValue(ahora + 5 * 60 * 1000 + 1);
    expect((await entrar(token)).status).toBe(400);
    reloj.mockRestore();
  });

  test('enlaza una cuenta con contraseña y avisa que la anterior dejó de servir', async () => {
    const { nonce } = await pedirNonce();
    const { body } = await entrar(firmar({ nonce, sub: 'app-cliente', email: 'cliente@cine.test' }));
    expect(body.data).toMatchObject({ contrasenaAnulada: true, user: { id: e.usuarios.cliente.id } });
    expect((await e.pedir('get', '/orders', 'cliente')).status).toBe(401);
  });

  test('explica por qué no se puede entrar', async () => {
    const casos = [
      [{ sub: 'app-2', email: 'otro@cine.test', email_verified: false }, 'GOOGLE_EMAIL_UNVERIFIED'],
      [{ sub: 'app-3', email: 'cliente@cine.test' }, 'GOOGLE_OTHER_ACCOUNT']
    ];
    await e.pedir('patch', `/users/${e.usuarios.temporal.id}/status`, 'admin', { activo: false });
    casos.push([{ sub: 'app-4', email: 'temporal@cine.test' }, 'ACCOUNT_DISABLED']);
    for (const [datos, code] of casos) {
      const { status, body } = await entrar(firmar({ ...datos, nonce: (await pedirNonce()).nonce }));
      expect([status, body.code]).toEqual([403, code]);
      expect(body.error).toMatch(/\.$/);
    }
  });

  test('al registrarse, la sesión dura 30 días solo si se pide', async () => {
    const horas = async (email, extra) => {
      const { body } = await e.pedir('post', '/auth/register', null, {
        nombre: 'Persona Nueva', email, password: 'clave-nueva-1', confirmarPassword: 'clave-nueva-1', aceptaTerminos: true, mayorDe15: true, ...extra
      });
      const { exp, iat } = jwt.decode(body.data.token);
      return (exp - iat) / 3600;
    };
    expect(await horas('uno@cine.test', {})).toBe(12);
    expect(await horas('dos@cine.test', { recordar: 'true' })).toBe(12);
    expect(await horas('tres@cine.test', { recordar: true })).toBe(30 * 24);
  });
});
