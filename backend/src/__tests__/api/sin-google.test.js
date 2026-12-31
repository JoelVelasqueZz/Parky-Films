/** La app funciona sin credenciales de Google, también con el valor que traía la plantilla */
const { crearEntorno } = require('./entorno');

describe.each([['vacías', ''], ['de relleno', 'local-disabled']])('Credenciales de Google %s', (_, valor) => {
  let e;
  beforeAll(async () => {
    jest.resetModules();
    e = await crearEntorno({ GOOGLE_CLIENT_ID: valor, GOOGLE_CLIENT_SECRET: valor });
  });
  afterAll(() => e.cerrar());

  test('arranca, no ofrece Google y explica por qué si se intenta', async () => {
    expect((await e.pedir('get', '/auth/providers')).body.data).toEqual({ google: false });
    for (const ruta of ['/auth/google', '/auth/google/callback?code=x']) {
      const res = await e.pedir('get', ruta);
      expect(res.headers.location).toBe('http://localhost:4200/login?error=google_no_disponible');
    }
    for (const ruta of ['/auth/google/nonce', '/auth/google/token']) {
      const { status, body } = await e.pedir('post', ruta, null, { idToken: 'x' });
      expect([status, body.code]).toEqual([409, 'GOOGLE_UNAVAILABLE']);
    }
    expect((await e.pedir('get', '/auth/verify', 'cliente')).status).toBe(200);
  });
});
