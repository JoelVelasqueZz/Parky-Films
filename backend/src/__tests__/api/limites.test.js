/** Límites de intentos, cabeceras y lo que queda escrito en los registros */
const { crearEntorno } = require('./entorno');

describe('Límites, cabeceras y registros', () => {
  let e;
  let salida;
  let espias;
  beforeAll(async () => {
    e = await crearEntorno();
    salida = '';
    espias = ['log', 'info', 'warn', 'error'].map((metodo) =>
      jest.spyOn(console, metodo).mockImplementation((...args) => {
        salida += `${require('util').format(...args)}\n`;
      })
    );
  });
  afterAll(async () => {
    espias.forEach((espia) => espia.mockRestore());
    await e.cerrar();
  });

  const entrar = (email, password) => e.pedir('post', '/auth/login', null, { email, password });

  test('el sexto fallo con el mismo correo responde 429 y otro correo sigue entrando', async () => {
    for (let i = 0; i < 5; i++) expect((await entrar('cliente@cine.test', 'incorrecta')).status).toBe(401);
    const sexto = await entrar('CLIENTE@cine.test', e.CLAVE);
    expect(sexto.status).toBe(429);
    expect(sexto.body.error).toContain('15 minutos');
    expect(Number(sexto.headers['retry-after'])).toBeGreaterThan(0);
    expect((await entrar('otro@cine.test', e.CLAVE)).status).toBe(200);
  });

  test('entrar bien muchas veces no bloquea', async () => {
    for (let i = 0; i < 8; i++) expect((await entrar('admin@cine.test', e.CLAVE)).status).toBe(200);
  });

  test('la recuperación admite 3 solicitudes por correo, exista o no la cuenta', async () => {
    for (const email of ['otro@cine.test', 'nadie@cine.test']) {
      const estados = [];
      for (let i = 0; i < 4; i++)
        estados.push((await e.pedir('post', '/auth/forgot-password', null, { email })).status);
      expect(estados).toEqual([200, 200, 200, 429]);
    }
  });

  test('cambiar la contraseña admite 5 fallos por cuenta', async () => {
    const cuerpo = { currentPassword: 'incorrecta', newPassword: 'clave-nueva-1', confirmNewPassword: 'clave-nueva-1' };
    for (let i = 0; i < 5; i++)
      expect((await e.pedir('put', '/auth/change-password', 'otro', cuerpo)).status).toBe(401);
    expect((await e.pedir('put', '/auth/change-password', 'otro', cuerpo)).status).toBe(429);
  });

  test('una cuenta admite 30 intentos de pago y no frena a las demás', async () => {
    const intentar = (usuario) => e.pedir('post', '/checkout/payments', usuario, {});
    for (let i = 0; i < 30; i++) expect((await intentar('cliente')).status).toBe(400);
    expect((await intentar('cliente')).status).toBe(429);
    expect((await intentar('otro')).status).toBe(400);
  });

  test('un login fallido compara un hash aunque la cuenta no exista', async () => {
    const comparar = jest.spyOn(require('bcryptjs'), 'compare');
    expect((await entrar('nadie@cine.test', 'incorrecta')).status).toBe(401);
    expect(comparar).toHaveBeenCalledTimes(1);
    expect(require('bcryptjs').getRounds(comparar.mock.calls[0][1])).toBe(12);
    comparar.mockRestore();
  });

  test('las respuestas llevan cabeceras de seguridad y no anuncian Express', async () => {
    const { headers } = await e.pedir('get', '/health');
    expect(headers['x-content-type-options']).toBe('nosniff');
    expect(headers['x-frame-options']).toBe('SAMEORIGIN');
    expect(headers['x-powered-by']).toBeUndefined();
  });

  test('un JSON incompleto responde 400', async () => {
    const res = await e
      .request(e.app)
      .post('/api/auth/login')
      .set('Content-Type', 'application/json')
      .send('{"email":"roto@cine.test","password":"secreto-roto"');
    expect(res.status).toBe(400);
    expect(JSON.stringify(res.body)).not.toContain('secreto-roto');
  });

  test('los errores de validación no devuelven lo que se escribió', async () => {
    require('../../shared/middleware/limits').compra.resetKey(String(e.usuarios.cliente.id));
    const res = await e.pedir('post', '/checkout/payments', 'cliente', {
      clave: 'secreto-escrito',
      metodo: 'secreto-escrito',
      cliente: { nombre: 'x', email: 'secreto-escrito' }
    });
    expect(res.status).toBe(400);
    expect(res.body.fields.length).toBeGreaterThan(0);
    expect(JSON.stringify(res.body)).not.toContain('secreto-escrito');
  });

  test('los registros no contienen contraseñas, tokens ni correos', async () => {
    await expect(
      e.query('INSERT INTO usuarios (nombre, email, password_hash) VALUES ($1, $2, $3)', [
        'Repetido',
        'cliente@cine.test',
        'x'
      ])
    ).rejects.toMatchObject({ code: '23505' });
    await expect(e.query('SELECT $1::int', ['dato-privado'])).rejects.toMatchObject({ code: '22P02' });
    const error = await e.query('SELECT $1::int', ['dato-privado']).catch((err) => err);
    console.error('Error:', error);

    expect(salida).toContain('duplicate key value');
    expect(salida).toContain('Error de PostgreSQL 22P02');
    for (const secreto of [
      '@cine.test',
      e.CLAVE,
      'incorrecta',
      'secreto',
      'dato-privado',
      ...Object.values(e.usuarios).map((u) => u.token)
    ]) {
      expect(salida).not.toContain(secreto);
    }
  });

  test('cambiar una letra por su parecida en Unicode no abre otra cuenta de intentos', async () => {
    const users = require('../../modules/users/users.repository');
    const resets = require('../../modules/auth/password-reset.service');
    expect(await users.findByEmail('CLIENTE@cine.test')).toBeTruthy();
    expect(await users.findByEmail('clİente@cine.test')).toBeFalsy();
    expect(await resets.createToken('clİente@cine.test')).toBeNull();
  });
});
