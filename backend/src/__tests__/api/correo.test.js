/** Comprobante de compra. Nunca se envía un correo real */
const mockSendMail = jest.fn();
jest.mock('nodemailer', () => ({ createTransport: () => ({ sendMail: mockSendMail }) }));

const { randomUUID } = require('crypto');
const { crearEntorno } = require('./entorno');

const esperar = async (condicion) => {
  for (let i = 0; i < 400 && !condicion(); i++) await new Promise((r) => setTimeout(r, 20));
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

    // El QR del correo es el de la compra, y también se puede leer el código
    const pedido = (await e.pedir('get', `/orders/${body.data.ordenId}`, 'cliente')).body.data;
    expect(pedido.codigoEntrada).toMatch(/^[2-9A-HJKMNP-Z]{10}$/);
    for (const version of [correo.html, correo.text]) expect(version).toContain(pedido.codigoEntrada);
    const qr = correo.attachments.find((imagen) => imagen.cid === 'qr').content;
    expect(`data:image/png;base64,${qr.toString('base64')}`).toBe(pedido.codigoQr);
    expect(correo.html).toContain('cid:qr');
    expect(correo.html).toContain('identificación');
  });

  test('el póster va dentro del correo solo si es del catálogo', async () => {
    const enviar = async (poster) => {
      mockSendMail.mockClear();
      await e.query('UPDATE peliculas SET poster = $1', [poster]);
      const { rows } = await e.query(
        "INSERT INTO asientos (funcion_id, fila, numero, precio) SELECT $1, 'Z', COUNT(*) + 1, 5 FROM asientos RETURNING id",
        [e.ids.funcion]
      );
      const reserva = await e.pedir('post', '/holds', 'cliente', { funcionId: e.ids.funcion, asientos: [{ asientoId: rows[0].id }] });
      expect((await comprar({ reservaId: reserva.body.data.id })).status).toBe(201);
      await esperar(() => mockSendMail.mock.calls.length > 0);
      return mockSendMail.mock.calls[0][0];
    };
    const conPoster = await enviar('assets/movies/avengers-doomsday.jpg');
    expect(conPoster.attachments.map((imagen) => imagen.cid)).toEqual(['logo', 'qr', 'poster']);
    for (const poster of ['https://otro.test/x.jpg', 'assets/../../.env.png', 'assets/movies/no-existe.jpg']) {
      const sinPoster = await enviar(poster);
      expect(sinPoster.attachments.map((imagen) => imagen.cid)).toEqual(['logo', 'qr']);
      expect(sinPoster.html).not.toContain('cid:poster');
    }
  });

  test('una compra solo del bar lleva el QR del bar, y no habla de la entrada del cine', async () => {
    const res = await comprar();
    await esperar(() => mockSendMail.mock.calls.length > 0);
    const correo = mockSendMail.mock.calls[0][0];
    const pedido = (await e.pedir('get', `/orders/${res.body.data.ordenId}`, 'cliente')).body.data;
    expect(pedido.pedidoBar.qr).toMatch(/^PF-S1:/);
    for (const version of [correo.html, correo.text]) {
      expect(version).toContain(pedido.pedidoBar.qr.slice(6));
      expect(version).toContain('muestra este código QR en el bar');
      expect(version).not.toMatch(/en la entrada del cine|Código de entrada/);
    }
    // El QR dibujado es el del bar, no el de una entrada
    const dibujo = correo.attachments.find((imagen) => imagen.cid === 'qr').content;
    expect(`data:image/png;base64,${dibujo.toString('base64')}`).toBe(pedido.pedidoBar.codigoQr);
    expect([pedido.codigoEntrada, pedido.codigoQr]).toEqual([null, null]);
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
    await esperar(() => mockSendMail.mock.calls.length > 0);
    expect(mockSendMail).toHaveBeenCalledTimes(1);
  });

  test('un comprobante que falló se reintenta, y una vez enviado no se repite', async () => {
    const { sendPending } = require('../../modules/orders/notices.service');
    mockSendMail.mockRejectedValueOnce(Object.assign(new Error('sin red'), { code: 'EDNS' }));
    const { ordenId } = (await comprar()).body.data;
    await esperar(() => errores.mock.calls.length > 0);
    await sendPending(ordenId);
    await sendPending(ordenId);
    expect(mockSendMail).toHaveBeenCalledTimes(2);
    expect(mockSendMail.mock.calls[1][0].text).toContain(ordenId);
    const { rows } = await e.query('SELECT tipo, intentos, enviado_en IS NOT NULL AS enviado FROM avisos_pendientes WHERE orden_id = $1', [ordenId]);
    expect(rows).toEqual([{ tipo: 'compra', intentos: 2, enviado: true }]);
  });

  test('no sale tarde: ni el de una compra ya cancelada ni uno de hace más de un día', async () => {
    const { sendPending } = require('../../modules/orders/notices.service');
    process.env.EMAIL_PASSWORD = '';
    const cancelada = (await comprar()).body.data.ordenId;
    const antigua = (await comprar()).body.data.ordenId;
    const reciente = (await comprar()).body.data.ordenId;
    process.env.EMAIL_PASSWORD = 'de-prueba';
    await e.query("UPDATE ordenes SET estado = 'cancelada' WHERE id = $1", [cancelada]);
    await e.query("UPDATE avisos_pendientes SET fecha_creacion = now() - interval '25 hours' WHERE orden_id = $1", [antigua]);
    for (const id of [cancelada, antigua, reciente]) await sendPending(id);
    expect(mockSendMail).toHaveBeenCalledTimes(1);
    expect(mockSendMail.mock.calls[0][0].text).toContain(reciente);
  });

  test('la respuesta del pago dice a qué correo va el comprobante, solo si el servidor envía correos', async () => {
    expect((await comprar()).body.data.correo).toBe('ana@cine.test');
    process.env.EMAIL_PASSWORD = '';
    expect((await comprar()).body.data.correo).toBeNull();
    process.env.EMAIL_PASSWORD = 'de-prueba';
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

  test('cancelar uno mismo no manda correo; si cancela el cine, sí', async () => {
    const comprarEntrada = async (numero) => {
      const { rows } = await e.query("INSERT INTO asientos (funcion_id, fila, numero, precio) VALUES ($1, 'Y', $2, 5) RETURNING id", [
        e.ids.funcion,
        numero
      ]);
      const reserva = await e.pedir('post', '/holds', 'cliente', { funcionId: e.ids.funcion, asientos: [{ asientoId: rows[0].id }] });
      const { ordenId } = (await comprar({ reservaId: reserva.body.data.id })).body.data;
      await esperar(() => mockSendMail.mock.calls.length > 0);
      mockSendMail.mockClear();
      return ordenId;
    };
    const propia = await comprarEntrada(1);
    expect((await e.pedir('post', `/orders/${propia}/cancel`, 'cliente', {})).status).toBe(200);
    await new Promise((r) => setTimeout(r, 100));
    expect(mockSendMail).not.toHaveBeenCalled();

    const delCine = await comprarEntrada(2);
    await e.pedir('post', `/functions/${e.ids.funcion}/cancel`, 'admin', { motivo: 'Falla del proyector' });
    const suya = () => mockSendMail.mock.calls.find(([correo]) => correo.text.includes(delCine));
    await esperar(suya);
    expect(suya()[0]).toMatchObject({ to: 'ana@cine.test', subject: expect.stringContaining('Se canceló tu función') });
    expect(suya()[0].text).toContain('Falla del proyector');
    expect(mockSendMail.mock.calls.some(([correo]) => correo.text.includes(propia))).toBe(false);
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
