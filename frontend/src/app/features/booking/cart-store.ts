import { Injectable, computed, signal } from '@angular/core';

import { BarProduct, ProductExtra, ProductSize } from '../bar/bar-api';
import { Movie } from '../movies/movie-api';
import { Showtime } from './showtime-api';

export interface SeatInfo {
  id: number;
  seatId: string;
  precio: number;
  esVip: boolean;
}

export interface BarOptions {
  tamano?: ProductSize;
  extras?: ProductExtra[];
  notas?: string;
}

/** Lo que se guarda en el navegador: cambiar un nombre descarta los carritos guardados */
export interface CartItem {
  id: string;
  tipo: 'pelicula' | 'bar';

  // Entradas
  pelicula?: Movie;
  funcion?: Showtime;
  asientosSeleccionados?: string[];
  asientosInfo?: SeatInfo[];

  // Productos del bar
  barProduct?: BarProduct;
  barOptions?: BarOptions;
  itemKey?: string;
  nombre?: string;

  cantidad: number;
  precio: number; // unitario; en entradas con asientos VIP, el promedio
  subtotal: number;
}

export interface TicketsToAdd {
  tipo: 'pelicula';
  pelicula: Movie;
  funcion: Showtime;
  cantidad: number;
  asientosSeleccionados?: string[];
  asientosInfo?: SeatInfo[];
  /** Suma de los asientos elegidos; sin ella se cobra el precio de la función */
  precioTotalReal?: number;
}

export interface BarProductToAdd {
  tipo: 'bar';
  producto: BarProduct;
  cantidad: number;
  opciones: BarOptions;
  precioTotal: number;
}

const STORAGE_KEY = 'movieCart';
const MAX_PER_PRODUCT = 10;

@Injectable({ providedIn: 'root' })
export class CartStore {
  private readonly list = signal<CartItem[]>([]);

  readonly items = this.list.asReadonly();
  readonly total = computed(() => this.items().reduce((total, item) => total + item.subtotal, 0));
  readonly count = computed(() => this.items().reduce((total, item) => total + item.cantidad, 0));

  constructor() {
    this.restore();
  }

  /** `false` si no se pudo agregar: sin existencias, repetido o por encima del máximo */
  addToCart(item: TicketsToAdd | BarProductToAdd): boolean {
    return item.tipo === 'pelicula' ? this.addTickets(item) : this.addBarProduct(item);
  }

  removeFromCart(itemId: string): void {
    this.save(this.items().filter((item) => item.id !== itemId));
  }

  updateQuantity(itemId: string, quantity: number): void {
    if (quantity <= 0) {
      this.removeFromCart(itemId);
      return;
    }
    this.save(
      this.items().map((item) => {
        if (item.id !== itemId) return item;
        const max = item.tipo === 'pelicula' ? item.funcion?.asientosDisponibles || 20 : MAX_PER_PRODUCT;
        return withQuantity(item, Math.min(quantity, max));
      })
    );
  }

  clearCart(): void {
    this.save([]);
  }

  isInCart(tipo: CartItem['tipo'], productId: number): boolean {
    return this.matching(tipo, productId).length > 0;
  }

  getItemQuantity(tipo: CartItem['tipo'], productId: number): number {
    return this.matching(tipo, productId).reduce((total, item) => total + item.cantidad, 0);
  }

  private matching(tipo: CartItem['tipo'], productId: number): CartItem[] {
    return this.items().filter(
      (item) => item.tipo === tipo && (tipo === 'pelicula' ? item.pelicula?.id : item.barProduct?.id) === productId
    );
  }

  private addTickets(tickets: TicketsToAdd): boolean {
    const { pelicula, funcion, asientosSeleccionados = [], asientosInfo = [], precioTotalReal } = tickets;
    const cantidad = tickets.cantidad || 1;
    if (funcion.asientosDisponibles < cantidad) return false;

    const repeated = this.items().some(
      (item) =>
        item.tipo === 'pelicula' &&
        item.pelicula?.id === pelicula.id &&
        item.funcion?.id === funcion.id &&
        JSON.stringify(item.asientosSeleccionados) === JSON.stringify(asientosSeleccionados)
    );
    if (repeated) return false;

    const subtotal = precioTotalReal || funcion.precio * cantidad;
    this.save([
      ...this.items(),
      {
        id: newId(),
        tipo: 'pelicula',
        pelicula,
        funcion,
        cantidad,
        precio: subtotal / cantidad,
        subtotal,
        asientosSeleccionados,
        asientosInfo
      }
    ]);
    return true;
  }

  private addBarProduct({ producto, opciones, precioTotal, ...rest }: BarProductToAdd): boolean {
    if (!producto.disponible) return false;

    const cantidad = rest.cantidad || 1;
    const itemKey = barItemKey(producto, opciones);
    const existing = this.items().find(
      (item) => item.tipo === 'bar' && item.barProduct?.id === producto.id && item.itemKey === itemKey
    );

    if (existing) {
      const total = existing.cantidad + cantidad;
      if (total > MAX_PER_PRODUCT) return false;
      this.save(this.items().map((item) => (item === existing ? withQuantity(item, total) : item)));
      return true;
    }

    this.save([
      ...this.items(),
      {
        id: newId(),
        tipo: 'bar',
        barProduct: producto,
        barOptions: opciones,
        itemKey,
        cantidad,
        precio: precioTotal / cantidad,
        subtotal: precioTotal,
        nombre: barItemName(producto, opciones)
      }
    ]);
    return true;
  }

  private save(items: CartItem[]): void {
    this.list.set(items);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch (error) {
      console.error('Error guardando carrito:', error);
    }
  }

  private restore(): void {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) return;

    try {
      const items: CartItem[] = JSON.parse(saved);
      this.save(items.some(usesOldNames) ? [] : items);
    } catch (error) {
      console.error('Error cargando carrito:', error);
    }
  }
}

/** Guardado cuando la API todavía nombraba los campos como la base de datos */
const usesOldNames = (item: CartItem): boolean =>
  'asientos_seleccionados' in item || (!!item.barProduct && !('esCombo' in item.barProduct));

const withQuantity = (item: CartItem, cantidad: number): CartItem => ({
  ...item,
  cantidad,
  subtotal: item.precio * cantidad
});

const newId = (): string => Date.now().toString() + Math.random().toString(36).slice(2, 11);

/** Dos productos son la misma línea si coinciden tamaño y extras */
function barItemKey(product: BarProduct, { tamano, extras }: BarOptions): string {
  const size = tamano ? `_size_${tamano.nombre}` : '';
  const added = extras?.length
    ? `_extras_${extras
        .map((extra) => extra.nombre)
        .sort()
        .join('_')}`
    : '';
  return `bar_${product.id}${size}${added}`;
}

function barItemName(product: BarProduct, { tamano, extras }: BarOptions): string {
  const size = tamano ? ` (${tamano.nombre})` : '';
  const added = extras?.length ? ` + ${extras.map((extra) => extra.nombre).join(', ')}` : '';
  return `${product.nombre}${size}${added}`;
}
