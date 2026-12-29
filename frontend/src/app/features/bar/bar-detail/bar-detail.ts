import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { of } from 'rxjs';
import { catchError, map, switchMap, tap } from 'rxjs/operators';

import { AuthSession } from '../../../core/auth/auth-session';
import { Confirmer } from '../../../shared/confirm/confirmer';
import { FlyToCart } from '../../../shared/motion';
import { ImageFallback } from '../../../shared/poster';
import { PosterTint } from '../../../shared/poster-tint';
import { Toaster } from '../../../shared/toast/toaster';
import { CartStore, MAX_PER_PRODUCT } from '../../booking/cart-store';
import { BarApi, BarProduct, ProductExtra, ProductSize, finalPrice, hasDiscount, isSoldOut } from '../bar-api';

@Component({
  selector: 'app-bar-detail',
  templateUrl: './bar-detail.html',
  styleUrl: './bar-detail.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PosterTint, ImageFallback, FormsModule, FlyToCart, RouterLink]
})
export class BarDetail {
  private barApi = inject(BarApi);
  private router = inject(Router);
  private toaster = inject(Toaster);
  private cart = inject(CartStore);
  private confirmer = inject(Confirmer);
  protected readonly auth = inject(AuthSession);

  protected readonly product = signal<BarProduct | null>(null);
  protected readonly loading = signal(true);
  protected readonly size = signal<ProductSize | null>(null);
  protected readonly extras = signal<ProductExtra[]>([]);
  protected readonly quantity = signal(1);
  protected readonly notes = signal('');
  protected readonly maxQuantity = MAX_PER_PRODUCT;
  protected readonly soldOut = isSoldOut;

  /** Un tamaño elegido tiene su propio precio; sin tamaños, el del producto con su descuento */
  protected readonly basePrice = computed(() => {
    const product = this.product();
    return this.size()?.precio ?? (product ? finalPrice(product) : 0);
  });
  protected readonly extrasPrice = computed(() => this.extras().reduce((total, extra) => total + extra.precio, 0));
  protected readonly unitPrice = computed(() => this.basePrice() + this.extrasPrice());
  protected readonly total = computed(() => this.unitPrice() * this.quantity());
  protected readonly discounted = computed(() => {
    const product = this.product();
    return !!product && hasDiscount(product);
  });

  protected readonly summary = computed(() => {
    const extras = this.extras()
      .map((extra) => extra.nombre)
      .join(', ');
    const notes = this.notes().trim();
    return [
      this.size() && `Tamaño: ${this.size()!.nombre}`,
      extras && `Extras: ${extras}`,
      notes && `Notas: ${notes}`
    ].filter((line): line is string => !!line);
  });

  constructor() {
    inject(ActivatedRoute)
      .params.pipe(
        tap(() => {
          this.product.set(null);
          this.loading.set(true);
        }),
        map((params) => Number(params['id'])),
        switchMap((id) =>
          this.barApi.getById(id).pipe(
            catchError((error) => {
              console.error('Error al cargar producto:', error);
              this.toaster.showError('Producto no encontrado');
              this.router.navigate(['/bar']);
              return of(null);
            })
          )
        ),
        takeUntilDestroyed()
      )
      .subscribe((product) => {
        this.product.set(product);
        this.loading.set(false);
        this.resetChoices();
      });
  }

  protected hasExtra(extra: ProductExtra): boolean {
    return this.extras().some((chosen) => chosen.nombre === extra.nombre);
  }

  protected toggleExtra(extra: ProductExtra): void {
    this.extras.update((extras) =>
      this.hasExtra(extra) ? extras.filter((chosen) => chosen.nombre !== extra.nombre) : [...extras, extra]
    );
  }

  protected async add(product: BarProduct): Promise<void> {
    if (!this.addToCart(product)) return;

    const goToCart = await this.confirmer.ask({
      title: 'Agregado al carrito',
      lines: [`${this.quantity()} × ${product.nombre}`],
      accept: 'Ver carrito',
      reject: 'Seguir en el bar'
    });
    if (goToCart) this.router.navigate(['/cart']);
    else this.resetChoices();
  }

  protected buyNow(product: BarProduct): void {
    if (this.addToCart(product)) this.router.navigate(['/checkout']);
  }

  private addToCart(product: BarProduct): boolean {
    const added = this.cart.add(product, {
      cantidad: this.quantity(),
      tamano: this.size(),
      extras: this.extras(),
      notas: this.notes().trim()
    });
    if (!added) this.toaster.showError(`Puedes llevar hasta ${MAX_PER_PRODUCT} unidades de cada producto`);
    return added;
  }

  private resetChoices(): void {
    this.size.set(this.product()?.tamanos?.[0] ?? null);
    this.extras.set([]);
    this.quantity.set(1);
    this.notes.set('');
  }
}
