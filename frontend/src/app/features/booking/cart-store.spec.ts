import { TestBed } from '@angular/core/testing';

import { canguil } from '../../../testing/purchase';
import { appTestingModule } from '../../../testing/test-providers';
import { CartStore } from './cart-store';

describe('CartStore', () => {
  const open = () => {
    TestBed.resetTestingModule().configureTestingModule(appTestingModule);
    return TestBed.inject(CartStore);
  };

  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());

  it('junta el mismo producto con las mismas opciones y separa las distintas', () => {
    const cart = open();
    const queso = { id: 9, nombre: 'Queso', precio: 1 };

    cart.add(canguil(), { cantidad: 1 });
    cart.add(canguil(), { cantidad: 2 });
    cart.add(canguil(), { cantidad: 1, extras: [queso] });

    expect(cart.items().map((item) => item.cantidad)).toEqual([3, 1]);
    expect(cart.items()[1].detalle).toBe('Extras: Queso');
    expect(cart.quantityOf(3)).toBe(4);
  });

  it('no deja pasar de 10 unidades ni agregar lo que no está a la venta', () => {
    const cart = open();

    expect(cart.add(canguil(), { cantidad: 10 })).toBe(true);
    expect(cart.add(canguil(), { cantidad: 1 })).toBe(false);
    expect(cart.add(canguil({ id: 4, disponible: false }), { cantidad: 1 })).toBe(false);
    expect(cart.count()).toBe(10);
  });

  it('se conserva al recargar y nunca guarda precios', () => {
    open().add(canguil(), { cantidad: 2 });

    expect(open().items()[0]).toMatchObject({ productoId: 3, cantidad: 2 });
    expect(JSON.stringify({ ...localStorage })).not.toContain('precio');
  });

  it('descarta sin error un carrito guardado con los nombres anteriores de la API', () => {
    const line = { id: '1', tipo: 'bar', barProduct: { id: 3, es_combo: false }, cantidad: 1, precio: 4, subtotal: 4 };
    localStorage.setItem('movieCart', JSON.stringify([line]));

    expect(open().items()).toEqual([]);
  });

  it('descarta las entradas de un carrito anterior, que no tenían asientos apartados', () => {
    localStorage.setItem(
      'movieCart',
      JSON.stringify([
        { id: '1', tipo: 'pelicula', asientos_seleccionados: ['A1'], cantidad: 1, precio: 5, subtotal: 5 },
        { id: '2', tipo: 'pelicula', asientosSeleccionados: ['A1'], cantidad: 1, precio: 5, subtotal: 5 }
      ])
    );

    expect(open().items()).toEqual([]);
  });

  it('conserva los productos del bar de un carrito anterior', () => {
    const line = { id: '1', tipo: 'bar', barProduct: canguil(), cantidad: 2, precio: 4, subtotal: 8 };
    localStorage.setItem('movieCart', JSON.stringify([line]));

    expect(open().items()).toMatchObject([{ productoId: 3, nombre: 'Canguil', cantidad: 2 }]);
    expect(localStorage.getItem('movieCart')).toBeNull();
  });
});
