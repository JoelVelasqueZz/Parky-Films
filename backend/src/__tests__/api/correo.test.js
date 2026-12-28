/** Comprobante de compra. Nunca se envía un correo real */
const mockSendMail = jest.fn();
jest.mock('nodemailer', () => ({ createTransport: () => ({ sendMail: mockSendMail }) }));

const { randomUUID } = require('crypto');
const { crearEntorno } = require('./entorno');

const esperar = async (condicion) => {
  for (let i = 0; i < 100 && !condicion(); i++) await new Promise((r) => setTimeout(r, 20));
};

describe('Comprobante de compra', () => {
  let e;
  let errores;
  beforeAll(async () => {
    e = await crearEntorno({ EMAIL_USER: 'cine@cine.test', EMAIL_PASSWORD: 'de-prueba' });
    await e.query("UPDATE peliculas SET titulo = 'Luz <b>verde</b>'");
  });
  beforeEach(() => {
    mockSendMail.mockReset().mockResolvedValue({});
    errores = jest.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => errores.mockRestore());
  afterAll(() => e.cerrar());

  const comprar = (cambios) =>
    e.pedir('post', '/checkout/payments', 'cliente', {
      clave: randomUUID(),
      metodo: 'tarjeta',
      tarjeta: 'aprobada',
      cliente: { nombre: 'Ana Prueba', email: 'ana@cine.test' },
      productos: [{ productoId: e.ids.producto, cantidad: 2 }],
      ...cambios
    });

  test('lleva película, función, sala, asientos, snacks, desglose, logo y el aviso de que no es factura', async () => {
    const { rows } = await e.query("SELECT id FROM asientos WHERE numero = 2");
    const reserva = await e.pedir('post', '/holds', 'cliente', {
      funcionId: e.ids.funcion,
      asientos: [{ asientoId: rows[0].id, tipoEntrada: 'nino' }]
    });
    const { body } = await comprar({ reservaId: reserva.body.data.id });
    await esperar(() => mockSendMail.mock.calls.length > 0);
    const correo = mockSendMail.mock.calls[0][0];
    expect(correo.to).toBe('ana@cine.test');
    // 5 × 75 % + 2 × 4 = 11.75; cargo 0.59; impuesto 0.99
    for (const texto of [body.data.ordenId, '20:00', 'Sala 1', 'A2', 'Niño', '2 × Nachos', '$11.75', '$0.59', '$0.99', '$13.33', 'no es una factura']) {
      expect(correo.text).toContain(texto);
      expect(correo.html).toContain(texto);
    }
    expect(correo.html).toContain('Luz &lt;b&gt;verde&lt;/b&gt;');
    expect(correo.html).not.toContain('<b>verde</b>');
    expect(correo.attachments[0].cid).toBe('logo');
  });

  test('si el correo falla, la compra queda guardada y el registro no muestra la dirección', async () => {
    mockSendMail.mockRejectedValue(Object.assign(new Error('550 ana@cine.test'), { code: 'EENVELOPE' }));
    const res = await comprar();
    expect(res.status).toBe(201);
    await esperar(() => errores.mock.calls.length > 0);
    expect(errores.mock.calls.flat().join(' ')).toContain('EENVELOPE');
    expect(errores.mock.calls.flat().join(' ')).not.toContain('ana@cine.test');
    expect((await e.pedir('get', `/orders/${res.body.data.ordenId}`, 'cliente')).body.data.estado).toBe('completada');
  });

  test('si el servidor de correo no contesta, la compra responde igual', async () => {
    mockSendMail.mockReturnValue(new Promise(() => {}));
    const res = await comprar();
    expect(res.status).toBe(201);
    expect(mockSendMail).toHaveBeenCalledTimes(1);
  });

  test('un pago rechazado o repetido no manda otro correo', async () => {
    await comprar({ tarjeta: 'rechazada' });
    const clave = randomUUID();
    await comprar({ clave });
    await comprar({ clave });
    await new Promise((r) => setTimeout(r, 100));
    expect(mockSendMail).toHaveBeenCalledTimes(1);
  });

  test('sin configurar no se envía nada y la compra funciona', async () => {
    process.env.EMAIL_PASSWORD = '';
    expect((await comprar()).status).toBe(201);
    process.env.EMAIL_PASSWORD = 'de-prueba';
    expect(mockSendMail).not.toHaveBeenCalled();
    expect(errores).not.toHaveBeenCalled();
  });

  test('si PostgreSQL corta las conexiones, la API sigue funcionando', async () => {
    await e.query('SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = current_database() AND pid <> pg_backend_pid()');
    await new Promise((r) => setTimeout(r, 100));
    const { transaction } = require('../../shared/db');
    await expect(
      transaction(async (db) => {
        const { rows } = await db.query('SELECT pg_backend_pid() AS pid');
        await e.query('SELECT pg_terminate_backend($1)', [rows[0].pid]);
        await new Promise((r) => setTimeout(r, 100));
        await db.query('SELECT 1');
      })
    ).rejects.toThrow();
    expect((await e.pedir('get', '/movies')).status).toBe(200);
  });
});
