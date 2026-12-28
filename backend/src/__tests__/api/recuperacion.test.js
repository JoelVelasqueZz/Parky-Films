/** Recuperación de contraseña, con y sin correo configurado. Nunca se envía un correo real. */
const mockSendMail = jest.fn();
jest.mock('nodemailer', () => ({ createTransport: () => ({ sendMail: mockSendMail }) }));

const { crearEntorno } = require('./entorno');

const NUEVA = 'otra-clave-nueva';
const esperar = async (condicion) => {
  for (let i = 0; i < 100 && !condicion(); i++) await new Promise((r) => setTimeout(r, 20));
};

describe('Recuperación de contraseña', () => {
  let e;
  let avisos;
  beforeAll(async () => { e = await crearEntorno({ NODE_ENV: 'development' }); });
  afterAll(() => e.cerrar());
  beforeEach(() => {
    process.env.EMAIL_USER = '';
    process.env.EMAIL_PASSWORD = '';
    process.env.NODE_ENV = 'development';
    avisos = jest.spyOn(console, 'warn').mockImplementation(() => {});
    mockSendMail.mockReset().mockResolvedValue({});
  });
  afterEach(() => avisos.mockRestore());

  const pedirEnlace = (email) => e.pedir('post', '/auth/forgot-password', null, { email });
  const cambiar = (token, clave = NUEVA) =>
    e.pedir('post', '/auth/reset-password', null, { token, newPassword: clave, confirmPassword: clave });
  const entrar = (email, password) => e.pedir('post', '/auth/login', null, { email, password });
  const tokenDeLaTerminal = async (email) => {
    avisos.mockClear();
    await pedirEnlace(email);
    await esperar(() => avisos.mock.calls.length > 0);
    return avisos.mock.calls[0][0].match(/reset-password\/([0-9a-f]{64})/)[1];
  };

  test('la respuesta es idéntica exista o no la cuenta, y no contiene el enlace', async () => {
    const existe = await pedirEnlace('cliente@cine.test');
    const noExiste = await pedirEnlace('nadie@cine.test');
    expect(existe.status).toBe(200);
    expect(noExiste.status).toBe(200);
    expect(existe.body).toEqual(noExiste.body);
    expect(existe.body).toEqual({ data: null });
    await esperar(() => avisos.mock.calls.length > 0);
    expect(avisos).toHaveBeenCalledTimes(1);
  });

  test('el enlace de la terminal cambia la contraseña una sola vez', async () => {
    const token = await tokenDeLaTerminal('cliente@cine.test');
    const { rows } = await e.query('SELECT token FROM password_reset_tokens');
    expect(rows.map((r) => r.token)).not.toContain(token);

    const valido = await e.pedir('get', `/auth/validate-reset-token/${token}`);
    expect(valido.body.data.email).toBe('cliente@cine.test');

    expect((await cambiar(token, 'corta12')).status).toBe(400);
    expect((await cambiar(token, 'ñ'.repeat(37))).status).toBe(400);
    const dos = await Promise.all([cambiar(token), cambiar(token)]);
    expect(dos.map((r) => r.status).sort()).toEqual([200, 400]);

    expect((await entrar('cliente@cine.test', e.CLAVE)).status).toBe(401);
    expect((await entrar('cliente@cine.test', NUEVA)).status).toBe(200);
    expect((await e.pedir('get', `/auth/validate-reset-token/${token}`)).status).toBe(400);
  });

  test('pedir otro enlace anula el anterior, y uno vencido no sirve', async () => {
    const primero = await tokenDeLaTerminal('otro@cine.test');
    const segundo = await tokenDeLaTerminal('otro@cine.test');
    expect((await cambiar(primero)).status).toBe(400);
    await e.query(`UPDATE password_reset_tokens SET expires_at = CURRENT_TIMESTAMP - INTERVAL '1 second' WHERE usuario_id = $1`, [e.usuarios.otro.id]);
    expect((await cambiar(segundo)).status).toBe(400);
    expect((await entrar('otro@cine.test', e.CLAVE)).status).toBe(200);
  });

  test('una cuenta de Google puede crear una contraseña y entrar con ella', async () => {
    await e.query(`UPDATE usuarios SET oauth_provider = 'google', oauth_provider_id = '1', password_hash = NULL WHERE id = $1`, [e.usuarios.admin2.id]);
    expect((await entrar('admin2@cine.test', e.CLAVE)).status).toBe(401);
    expect((await cambiar(await tokenDeLaTerminal('admin2@cine.test'))).status).toBe(200);
    expect((await entrar('admin2@cine.test', NUEVA)).status).toBe(200);
  });

  test('fuera de desarrollo el enlace no aparece en la terminal', async () => {
    process.env.NODE_ENV = 'production';
    await pedirEnlace('admin@cine.test');
    await esperar(() => avisos.mock.calls.length > 0);
    expect(avisos.mock.calls.flat().join(' ')).not.toContain('reset-password');
  });

  describe('con correo configurado', () => {
    beforeEach(() => {
      process.env.EMAIL_USER = 'cine@cine.test';
      process.env.EMAIL_PASSWORD = 'de-prueba';
    });

    test('se envía a la dirección guardada en la cuenta', async () => {
      await pedirEnlace('ADMIN@cine.test');
      await esperar(() => mockSendMail.mock.calls.length > 0);
      const correo = mockSendMail.mock.calls[0][0];
      expect(correo.to).toBe('admin@cine.test');
      expect(correo.text).toMatch(/http:\/\/localhost:4200\/reset-password\/[0-9a-f]{64}/);
      expect(correo.html).toContain('Usuario admin');
      expect(avisos).not.toHaveBeenCalled();

      // Nodemailer arma el mensaje de verdad, pero lo devuelve en vez de enviarlo
      const { message } = await jest.requireActual('nodemailer')
        .createTransport({ streamTransport: true, buffer: true }).sendMail(correo);
      expect(message.toString()).toMatch(/^To: admin@cine\.test\r?$/m);
      expect(message.toString()).toContain('multipart/alternative');
      expect(correo.html).toContain('cid:logo');
      expect(message.toString()).toMatch(/Content-Id: <logo>/i);
    });

    test('si el envío falla, la respuesta es la misma y el registro no muestra la dirección', async () => {
      const errores = jest.spyOn(console, 'error').mockImplementation(() => {});
      mockSendMail.mockRejectedValue(Object.assign(new Error('550 admin@cine.test'), { code: 'EENVELOPE' }));
      const res = await pedirEnlace('admin@cine.test');
      await esperar(() => errores.mock.calls.length > 0);
      expect(res.status).toBe(200);
      expect(errores.mock.calls.flat().join(' ')).toContain('EENVELOPE');
      expect(errores.mock.calls.flat().join(' ')).not.toContain('admin@cine.test');
      errores.mockRestore();
    });
  });
});
