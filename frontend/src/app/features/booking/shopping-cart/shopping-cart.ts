import { CurrencyPipe, SlicePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { closeModal, openModal } from '../../../shared/modal';
import { ImageFallback } from '../../../shared/poster';
import { Toaster } from '../../../shared/toast/toaster';
import { CartItem, CartStore } from '../cart-store';
import { Pricing } from '../pricing';

const MODAL_ID = 'limpiarCarritoModal';

@Component({
  selector: 'app-shopping-cart',
  templateUrl: './shopping-cart.html',
  styleUrl: './shopping-cart.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, ImageFallback, SlicePipe, CurrencyPipe]
})
export class ShoppingCart implements OnInit {
  private cart = inject(CartStore);
  private router = inject(Router);
  private toaster = inject(Toaster);
  private pricing = inject(Pricing);

  protected readonly items = this.cart.items;
  protected readonly count = this.cart.count;
  protected readonly subtotal = this.cart.total;
  protected readonly serviceFee = computed(() => this.pricing.serviceFee(this.subtotal()));
  protected readonly taxes = computed(() => this.pricing.taxes(this.subtotal()));
  protected readonly total = computed(() => this.subtotal() + this.serviceFee() + this.taxes());
  protected readonly tickets = computed(() => this.summary('pelicula'));
  protected readonly bar = computed(() => this.summary('bar'));
  protected readonly processing = signal(false);

  ngOnInit(): void {
    this.pricing.refresh();
  }

  private summary(tipo: CartItem['tipo']): { count: number; subtotal: number } {
    return this.items()
      .filter((item) => item.tipo === tipo)
      .reduce((sum, item) => ({ count: sum.count + item.cantidad, subtotal: sum.subtotal + item.subtotal }), {
        count: 0,
        subtotal: 0
      });
  }

  protected remove(id: string): void {
    this.cart.removeFromCart(id);
    this.toaster.showInfo('Item eliminado del carrito');
  }

  protected changeQuantity(id: string, quantity: number): void {
    if (quantity < 1 || quantity > 10) {
      this.toaster.showWarning('La cantidad debe estar entre 1 y 10');
      return;
    }
    this.cart.updateQuantity(id, quantity);
    this.toaster.showSuccess('Cantidad actualizada');
  }

  protected askToClear(): void {
    openModal(MODAL_ID);
  }

  protected clear(): void {
    this.cart.clearCart();
    this.toaster.showSuccess('Carrito vaciado completamente');
    closeModal(MODAL_ID);
  }

  protected checkout(): void {
    if (this.items().length === 0) {
      this.toaster.showWarning('Tu carrito está vacío');
      return;
    }
    this.processing.set(true);
    // Simular validación
    setTimeout(() => {
      this.processing.set(false);
      this.router.navigate(['/checkout']);
    }, 1500);
  }

  protected displayName(item: CartItem): string {
    if (item.tipo === 'pelicula') return item.pelicula?.titulo ?? 'Item desconocido';
    return item.nombre || item.barProduct?.nombre || 'Producto del bar';
  }

  /** Tamaño y extras de un producto del bar */
  protected options(item: CartItem): string {
    const { tamano, extras } = item.barOptions ?? {};
    return [
      tamano && `Tamaño: ${tamano.nombre}`,
      extras?.length && `Extras: ${extras.map((extra) => extra.nombre).join(', ')}`
    ]
      .filter(Boolean)
      .join(' | ');
  }

  protected formatDate(date: string): string {
    if (!date) return '';
    return new Date(`${date}T00:00:00`).toLocaleDateString('es-ES', {
      weekday: 'short',
      month: 'short',
      day: 'numeric'
    });
  }
}
