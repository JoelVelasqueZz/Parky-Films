/** Pago simulado: la tarjeta no hace falta y nunca se guarda */
const { crearEntorno } = require('./entorno');

describe('Pago', () => {
  let e;
  beforeAll(async () => {
    e = await crearEntorno();
  });
  afterAll(() => e.cerrar());

  const compra = (cambios = {}) => ({
    nombreCliente: 'Ana Prueba',
    emailCliente: 'ana@cine.test',
    metodoPago: 'tarjeta',
    cartItems: [
      {
        tipo: 'pelicula',
        cantidad: 1,
        precio: 5,
        pelicula: { id: e.ids.pelicula, titulo: 'Película de prueba' },
        funcion: { id: e.ids.funcion, precio: 5 },
        asientosSeleccionados: ['A2']
      },
      {
        tipo: 'bar',
        cantidad: 2,
        precio: 4,
        productoId: e.ids.producto,
        barProduct: { id: e.ids.producto, nombre: 'Nachos', precio: 4 }
      }
    ],
    ...cambios
  });
  const pagar = (cuerpo) => e.pedir('post', '/orders/checkout/process', 'cliente', cuerpo);

  test('con tarjeta se compra sin enviar sus datos', async () => {
    const res = await pagar(compra());
    expect(res.status).toBe(201);
    const { rows } = await e.query('SELECT metodo_pago, estado FROM ordenes WHERE id = $1', [res.body.data.orderId]);
    expect(rows[0]).toEqual({ metodo_pago: 'Tarjeta de Crédito', estado: 'completada' });
  });

  test('si alguien envía la tarjeta, no queda en ninguna tabla', async () => {
    const res = await pagar(compra({ tarjeta: { numero: '4111111111111111', cvv: '987' } }));
    expect(res.status).toBe(201);
    const { rows: tablas } = await e.query(
      `SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE'`
    );
    for (const { table_name: tabla } of tablas) {
      const { rows } = await e.query(
        `SELECT count(*)::int AS n FROM "${tabla}" t WHERE t::text LIKE '%4111111111111111%'`
      );
      expect([tabla, rows[0].n]).toEqual([tabla, 0]);
    }
  });

  test('con PayPal pide el identificador de la transacción', async () => {
    expect((await pagar(compra({ metodoPago: 'paypal' }))).status).toBe(400);
    const res = await pagar(
      compra({ metodoPago: 'paypal', paypal: { transactionId: 'PP-1', payerId: 'P1', status: 'COMPLETED' } })
    );
    expect(res.status).toBe(201);
  });
});
