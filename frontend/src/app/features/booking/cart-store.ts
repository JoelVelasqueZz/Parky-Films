import { Injectable, computed, signal } from '@angular/core';

import { BarProduct, ProductExtra, ProductSize } from '../bar/bar-api';

/**
 * Un producto del bar elegido. Se guarda en el navegador sin precios: los calcula el servidor.
 * Las entradas no están aquí, sino en la reserva de asientos (`HoldStore`)
 */
export interface CartItem {
  id: string;
  productoId: number;
  nombre: string;
  /** «Tamaño: Grande | Extras: Queso» */
  detalle: string;
  tamanoId: number | null;
  extrasIds: number[];
  notas: string;
  cantidad: number;
}

export interface ProductChoice {
  cantidad: number;
  tamano?: ProductSize | null;
  extras?: ProductExtra[];
  notas?: string;
}

const STORAGE_KEY = 'parky.carrito';
const OLD_KEY = 'movieCart';
export const MAX_PER_PRODUCT = 10;

@Injectable({ providedIn: 'root' })
export class CartStore {
  private readonly list = signal<CartItem[]>(restore());

  readonly items = this.list.asReadonly();
  readonly count = computed(() => this.items().reduce((total, item) => total + item.cantidad, 0));

  /** `false` si no se pudo agregar: no está a la venta o pasa del máximo */
  add(product: BarProduct, choice: ProductChoice): boolean {
    if (!product.disponible) return false;
    const item = toItem(product, choice);
    const same = this.items().find((other) => sameChoice(other, item));
    if ((same?.cantidad ?? 0) + item.cantidad > MAX_PER_PRODUCT) return false;

    this.save(
      same
        ? this.items().map((other) => (other === same ? { ...other, cantidad: other.cantidad + item.cantidad } : other))
        : [...this.items(), item]
    );
    return true;
  }

  remove(id: string): void {
    this.save(this.items().filter((item) => item.id !== id));
  }

  setQuantity(id: string, quantity: number): void {
    const cantidad = Math.min(MAX_PER_PRODUCT, Math.max(1, quantity));
    this.save(this.items().map((item) => (item.id === id ? { ...item, cantidad } : item)));
  }

  clear(): void {
    this.save([]);
  }

  /** Unidades de un producto, sumando sus distintas opciones */
  quantityOf(productId: number): number {
    return this.items()
      .filter((item) => item.productoId === productId)
      .reduce((total, item) => total + item.cantidad, 0);
  }

  private save(items: CartItem[]): void {
    this.list.set(items);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch (error) {
      console.error('Error guardando carrito:', error);
    }
  }
}

const toItem = (product: BarProduct, { cantidad, tamano, extras = [], notas = '' }: ProductChoice): CartItem => ({
  id: crypto.randomUUID(),
  productoId: product.id,
  nombre: product.nombre,
  detalle: [
    tamano && `Tamaño: ${tamano.nombre}`,
    extras.length > 0 && `Extras: ${extras.map((extra) => extra.nombre).join(', ')}`
  ]
    .filter(Boolean)
    .join(' | '),
  tamanoId: tamano?.id ?? null,
  extrasIds: extras.map((extra) => extra.id!).sort((a, b) => a - b),
  notas,
  cantidad
});

const sameChoice = (a: CartItem, b: CartItem): boolean =>
  a.productoId === b.productoId &&
  a.tamanoId === b.tamanoId &&
  a.notas === b.notas &&
  a.extrasIds.join() === b.extrasIds.join();

function restore(): CartItem[] {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) return JSON.parse(saved);

    const old = JSON.parse(localStorage.getItem(OLD_KEY) ?? '[]');
    localStorage.removeItem(OLD_KEY);
    return old.flatMap(fromOldCart);
  } catch (error) {
    console.error('Error cargando carrito:', error);
    return [];
  }
}

interface OldItem {
  barProduct?: BarProduct;
  barOptions?: { tamano?: ProductSize; extras?: ProductExtra[]; notas?: string };
  cantidad: number;
}

/** Los carritos anteriores guardaban precios y entradas sin reservar: solo se conservan los productos del bar */
const fromOldCart = ({ barProduct, barOptions, cantidad }: OldItem): CartItem[] =>
  barProduct && 'esCombo' in barProduct ? [toItem(barProduct, { ...barOptions, cantidad })] : [];
