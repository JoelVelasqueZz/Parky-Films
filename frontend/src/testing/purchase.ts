import { BarProduct } from '../app/features/bar/bar-api';
import { Quote } from '../app/features/booking/checkout-api';
import { Hold } from '../app/features/booking/hold-store';

/** Datos de una compra para las pruebas, con la forma que devuelve la API */

export const USER = { id: 7, nombre: 'Ana Prueba', email: 'ana@cine.test', role: 'user' as const };

export const holdData = (seconds = 600, changes: Partial<Hold> = {}): Hold => ({
  id: 'reserva-1',
  estado: 'activa',
  horaServidor: new Date().toISOString(),
  vence: new Date(Date.now() + seconds * 1000).toISOString(),
  funcion: {
    id: 'funcion-1',
    fecha: '2030-05-01',
    hora: '20:00',
    sala: 'Sala 1',
    formato: '2D',
    precio: 10,
    peliculaId: 5,
    peliculaTitulo: 'Akira',
    peliculaPoster: 'poster.jpg'
  },
  asientos: [
    { asientoId: 11, asiento: 'C4', esVip: false, tipoEntrada: 'adulto', precio: 10 },
    { asientoId: 12, asiento: 'C5', esVip: false, tipoEntrada: 'nino', precio: 7.5 }
  ],
  ...changes
});

export const canguil = (changes: Partial<BarProduct> = {}) =>
  ({ id: 3, nombre: 'Canguil', precio: 4, esCombo: false, disponible: true, ...changes }) as BarProduct;

export const quoteData = (changes: Partial<Quote> = {}): Quote => ({
  funcion: null,
  entradas: [],
  productos: [
    {
      productoId: 3,
      nombre: 'Canguil',
      categoria: 'Snacks',
      imagen: null,
      esCombo: false,
      cantidad: 1,
      tamano: null,
      extras: [],
      notas: null,
      precioUnitario: 4,
      subtotalNormal: 4,
      subtotal: 4
    }
  ],
  promociones: [],
  subtotal: 4,
  cargoServicio: 0.2,
  impuestos: 0.34,
  totalSinDescuento: 4.54,
  puntos: { disponibles: 0, maximo: 0, usados: 0, descuento: 0, porGanar: 4 },
  total: 4.54,
  pideFacturacion: false,
  ...changes
});
