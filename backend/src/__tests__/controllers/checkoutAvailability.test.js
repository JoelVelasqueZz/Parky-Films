jest.mock('../../modules/orders/orders.repository');

const orders = require('../../modules/orders/orders.repository');
const checkout = require('../../modules/orders/checkout.service');

const FUNCION = '11111111-1111-1111-1111-111111111111';
const pelicula = (asientos, cantidad = asientos.length) => ({
  tipo: 'pelicula',
  cantidad,
  pelicula: { titulo: 'Coco' },
  funcion: { id: FUNCION },
  asientosSeleccionados: asientos
});
const bar = (id) => ({ tipo: 'bar', cantidad: 1, productoId: id, barProduct: { id, nombre: 'Canguil' } });

// Lo que devuelve la base: solo funciones activas, asientos libres y productos a la venta
function base({ cupo = null, libres = [], productos = [] }) {
  orders.findActiveShowtimes.mockResolvedValue(cupo === null ? [] : [{ id: FUNCION, asientosDisponibles: cupo }]);
  orders.findFreeSeats.mockResolvedValue(libres.map((asiento) => ({ funcionId: FUNCION, asiento })));
  orders.findAvailableProducts.mockResolvedValue(productos.map((id) => ({ id: String(id) })));
}

describe('Disponibilidad del carrito', () => {
  beforeEach(() => jest.resetAllMocks());

  test('acepta asientos libres y productos a la venta', async () => {
    base({ cupo: 10, libres: ['A1', 'A2'], productos: [7] });
    const r = await checkout.checkAvailability([pelicula(['A1', 'A2']), bar(7)]);
    expect(r).toMatchObject({ available: true, errors: [] });
    expect(r.items.map((i) => i.disponible)).toEqual([true, true]);
  });

  test('rechaza un asiento ocupado y dice cuál es', async () => {
    base({ cupo: 10, libres: ['A1'] });
    const r = await checkout.checkAvailability([pelicula(['A1', 'A2'])]);
    expect(r.available).toBe(false);
    expect(r.errors).toEqual(['Coco: Asientos no disponibles: A2']);
  });

  test('rechaza el mismo asiento repetido en el carrito', async () => {
    base({ cupo: 10, libres: ['A1'] });
    const r = await checkout.checkAvailability([pelicula(['A1']), pelicula(['A1'])]);
    expect(r.items.map((i) => i.disponible)).toEqual([true, false]);
  });

  test('suma las entradas de la misma función al comparar con el cupo', async () => {
    base({ cupo: 3 });
    const r = await checkout.checkAvailability([pelicula([], 2), pelicula([], 2)]);
    expect(r.errors).toEqual(['Coco: No quedan asientos suficientes']);
  });

  test('rechaza una función inactiva o inexistente', async () => {
    base({ cupo: null, libres: ['A1'] });
    const r = await checkout.checkAvailability([pelicula(['A1'])]);
    expect(r.errors).toEqual(['Coco: La función ya no está disponible']);
  });

  test('rechaza un producto retirado del bar y no consulta funciones', async () => {
    base({ productos: [] });
    const r = await checkout.checkAvailability([bar(7)]);
    expect(r.errors).toEqual(['Canguil: Producto no disponible']);
    expect(orders.findActiveShowtimes).not.toHaveBeenCalled();
    expect(orders.findFreeSeats).not.toHaveBeenCalled();
  });
});
