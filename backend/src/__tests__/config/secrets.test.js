const { getSecret, checkSecrets } = require('../../shared/config/secrets');
const JWTUtils = require('../../modules/auth/jwt');

describe('Claves obligatorias', () => {
  const original = process.env;

  beforeEach(() => {
    process.env = { ...original, JWT_SECRET: 'clave-de-prueba-jwt', SESSION_SECRET: 'clave-de-prueba-sesion' };
  });
  afterAll(() => { process.env = original; });

  test('acepta las dos claves configuradas', () => {
    expect(() => checkSecrets()).not.toThrow();
    expect(getSecret('JWT_SECRET')).toBe('clave-de-prueba-jwt');
  });

  test.each(['JWT_SECRET', 'SESSION_SECRET'])('rechaza %s ausente, vacía o con el valor de la plantilla', (name) => {
    for (const value of [undefined, '', '   ', 'cambiar']) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
      expect(() => checkSecrets()).toThrow(name);
    }
  });

  test('no firma ni acepta tokens sin JWT_SECRET', () => {
    const datos = { id: 1, sesion: 'una-sesion' };
    const token = JWTUtils.generateToken(datos, 60);
    expect(JWTUtils.verifyToken(token)).toMatchObject(datos);

    delete process.env.JWT_SECRET;
    expect(() => JWTUtils.generateToken(datos, 60)).toThrow('JWT_SECRET');
    expect(() => JWTUtils.verifyToken(token)).toThrow();
  });
});
