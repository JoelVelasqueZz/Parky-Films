import { TestBed } from '@angular/core/testing';

import { appTestingModule } from '../../../testing/test-providers';
import { CartStore } from './cart-store';

describe('CartStore', () => {
  let service: CartStore;

  beforeEach(() => {
    TestBed.configureTestingModule(appTestingModule);
    service = TestBed.inject(CartStore);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('descarta sin error un carrito guardado con los nombres anteriores de la API', () => {
    localStorage.setItem(
      'movieCart',
      JSON.stringify([
        { id: '1', tipo: 'bar', barProduct: { id: 3, es_combo: false }, cantidad: 1, precio: 4, subtotal: 4 }
      ])
    );

    TestBed.resetTestingModule().configureTestingModule(appTestingModule);

    expect(TestBed.inject(CartStore).getCartItems()).toEqual([]);
  });

  it('descarta también las entradas guardadas con los nombres anteriores', () => {
    localStorage.setItem(
      'movieCart',
      JSON.stringify([
        { id: '1', tipo: 'pelicula', asientos_seleccionados: ['A1'], cantidad: 1, precio: 5, subtotal: 5 }
      ])
    );

    TestBed.resetTestingModule().configureTestingModule(appTestingModule);

    expect(TestBed.inject(CartStore).getCartItems()).toEqual([]);
  });

  it('conserva un carrito con los nombres actuales', () => {
    const items = [
      { id: '1', tipo: 'bar', barProduct: { id: 3, esCombo: false }, cantidad: 1, precio: 4, subtotal: 4 },
      { id: '2', tipo: 'pelicula', asientosSeleccionados: ['A1'], cantidad: 1, precio: 5, subtotal: 5 }
    ];
    localStorage.setItem('movieCart', JSON.stringify(items));

    TestBed.resetTestingModule().configureTestingModule(appTestingModule);

    expect(TestBed.inject(CartStore).getCartItems().length).toBe(2);
    localStorage.removeItem('movieCart');
  });
});
