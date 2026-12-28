import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';

import { AuthSession } from '../../../core/auth/auth-session';
import { FlyToCart, Hop } from '../../../shared/motion';
import { ImageFallback } from '../../../shared/poster';
import { PosterTint } from '../../../shared/poster-tint';
import { Toaster } from '../../../shared/toast/toaster';
import { CartStore } from '../../booking/cart-store';
import { BarApi, BarProduct, finalPrice, hasDiscount, hasOptions } from '../bar-api';

type Order = 'ninguno' | 'precio-menor' | 'precio-mayor' | 'alfabetico' | 'combos';

interface MenuGroup {
  title: string;
  combos: boolean;
  products: BarProduct[];
}

const ALL = 'Todas';

/** Orden de la carta cuando no hay filtros. Una categoría nueva sale al final con su propio nombre. */
const SECTIONS: [string, string[]][] = [
  ['Combos', ['combos']],
  ['Canguil y snacks', ['snacks', 'palomitas']],
  ['Bebidas', ['bebidas']],
  ['Dulces y helados', ['dulces', 'helados']]
];

const SORTERS: Record<Order, ((a: BarProduct, b: BarProduct) => number) | null> = {
  ninguno: null,
  'precio-menor': (a, b) => a.precio - b.precio,
  'precio-mayor': (a, b) => b.precio - a.precio,
  alfabetico: (a, b) => a.nombre.localeCompare(b.nombre, 'es', { sensitivity: 'base' }),
  combos: (a, b) => Number(b.esCombo) - Number(a.esCombo)
};

const sameCategory = (product: BarProduct, category: string) =>
  product.categoria.toLowerCase() === category.toLowerCase();

const group = (title: string, products: BarProduct[]): MenuGroup => ({
  title,
  combos: products.every((product) => product.esCombo),
  products
});

@Component({
  selector: 'app-bar-list',
  templateUrl: './bar-list.html',
  styleUrl: './bar-list.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PosterTint, ImageFallback, FlyToCart, Hop, CurrencyPipe, RouterLink]
})
export class BarList {
  private barApi = inject(BarApi);
  private router = inject(Router);
  private toaster = inject(Toaster);
  protected readonly auth = inject(AuthSession);
  protected readonly cart = inject(CartStore);

  private readonly all = signal<BarProduct[]>([]);
  protected readonly loading = signal(true);
  protected readonly categories = signal<string[]>([]);
  protected readonly category = signal(ALL);
  protected readonly order = signal<Order>('ninguno');
  protected readonly onlyAvailable = signal(true);

  protected readonly hasFilters = computed(
    () => this.order() !== 'ninguno' || this.category() !== ALL || !this.onlyAvailable()
  );

  protected readonly products = computed(() => {
    const category = this.category();
    const products = this.all().filter(
      (product) =>
        (category === ALL || sameCategory(product, category)) && (!this.onlyAvailable() || product.disponible)
    );
    const sorter = SORTERS[this.order()];
    return sorter ? products.sort(sorter) : products;
  });

  /** Sin filtros la carta se lee por secciones; al filtrar u ordenar es una sola lista */
  protected readonly groups = computed(() => {
    const products = this.products();
    if (this.category() !== ALL || this.order() !== 'ninguno') {
      return products.length ? [group('', products)] : [];
    }

    const sections = new Map<string, BarProduct[]>(SECTIONS.map(([title]) => [title, []]));
    for (const product of products) {
      const category = (product.categoria || 'otros').toLowerCase();
      const title =
        SECTIONS.find(([, categories]) => categories.includes(category))?.[0] ??
        category.charAt(0).toUpperCase() + category.slice(1);
      sections.set(title, [...(sections.get(title) || []), product]);
    }
    return [...sections].filter(([, list]) => list.length).map(([title, list]) => group(title, list));
  });

  protected readonly hasOptions = hasOptions;
  protected readonly hasDiscount = hasDiscount;
  protected readonly finalPrice = finalPrice;

  constructor() {
    this.barApi.getAll().subscribe({
      next: (products) => {
        this.all.set(products);
        this.loading.set(false);
      },
      error: (error) => {
        console.error('Error al cargar productos:', error);
        this.toaster.showError('Error al cargar productos del bar');
        this.loading.set(false);
      }
    });
    this.barApi.getCategories().subscribe((categories) => this.categories.set(categories));

    inject(ActivatedRoute)
      .queryParams.pipe(takeUntilDestroyed())
      .subscribe((params) => {
        if (params['category']) this.category.set(params['category']);
      });
  }

  protected countIn(category: string): number {
    if (category === ALL) return this.all().length;
    return this.all().filter((product) => sameCategory(product, category)).length;
  }

  protected clearFilters(): void {
    this.order.set('ninguno');
    this.category.set(ALL);
    this.onlyAvailable.set(true);
  }

  /** «4 tamaños» o «3 extras», para saber qué se puede elegir antes de entrar */
  protected optionsSummary({ tamanos, extras }: BarProduct): string {
    const count = (n: number | undefined, one: string, many: string) => (n ? `${n} ${n === 1 ? one : many}` : '');
    return [count(tamanos?.length, 'tamaño', 'tamaños'), count(extras?.length, 'extra', 'extras')]
      .filter(Boolean)
      .join(' y ');
  }

  protected quantityInCart(product: BarProduct): number {
    return this.cart.getProductQuantity(product.id);
  }

  /** Solo para productos sin opciones; los demás se eligen en su detalle */
  protected add(product: BarProduct): void {
    const added = this.cart.addToCart({
      tipo: 'bar',
      producto: product,
      cantidad: 1,
      precioTotal: product.precio,
      opciones: {}
    });
    if (added) this.toaster.showSuccess(`"${product.nombre}" agregado al carrito`);
    else this.toaster.showError('Error al agregar al carrito');
  }

  protected open(product: BarProduct): void {
    this.router.navigate(['/bar', product.id]);
  }
}
