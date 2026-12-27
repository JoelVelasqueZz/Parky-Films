import { TarifasService } from '../../services/tarifas.service';
import { Component,OnInit,OnDestroy,ChangeDetectionStrategy } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { CartService,CartItem } from '../../services/cart.service';
import { ToastService } from '../../services/toast.service';
import { PosterDirective } from '../../directives/poster.directive';
import { SlicePipe, CurrencyPipe } from '@angular/common';

@Component({
    selector: 'app-shopping-cart',
    templateUrl: './shopping-cart.component.html',
    changeDetection: ChangeDetectionStrategy.Eager,
    styleUrls: ['./shopping-cart.component.css'],
    imports: [RouterLink, PosterDirective, SlicePipe, CurrencyPipe]
})
export class ShoppingCartComponent implements OnInit, OnDestroy {
  cartItems: CartItem[] = [];
  cargando: boolean = true;
  procesandoPago: boolean = false;
  private cartSubscription: Subscription = new Subscription();

  constructor(
    private cartService: CartService,
    private router: Router,
    private toastService: ToastService,
    private tarifasService: TarifasService
  ) {}

  ngOnInit(): void {
    this.tarifasService.refrescar();
    this.cargarCarrito();
  }

  ngOnDestroy(): void {
    this.cartSubscription.unsubscribe();
  }

  cargarCarrito(): void {
    this.cargando = true;
    
    // Suscribirse a los cambios del carrito
    this.cartSubscription = this.cartService.cart$.subscribe(items => {
      this.cartItems = items;
      this.cargando = false;
    });
  }

  // ==================== MÉTODOS DE GESTIÓN DE ITEMS ====================

  eliminarItem(itemId: string): void {
    this.cartService.removeFromCart(itemId);
    this.toastService.showInfo('Item eliminado del carrito');
  }

  /**
   *   Cambiar cantidad de productos del bar
   */
  cambiarCantidad(itemId: string, nuevaCantidad: number): void {
    if (nuevaCantidad < 1 || nuevaCantidad > 10) {
      this.toastService.showWarning('La cantidad debe estar entre 1 y 10');
      return;
    }

    this.cartService.updateQuantity(itemId, nuevaCantidad);
    this.toastService.showSuccess('Cantidad actualizada');
  }

  limpiarCarrito(): void {
    // Mostrar modal de Bootstrap
    const modalElement = document.getElementById('limpiarCarritoModal');
    if (modalElement) {
      const modal = new (window as any).bootstrap.Modal(modalElement);
      modal.show();
    }
  }

  confirmarLimpiarCarrito(): void {
    this.cartService.clearCart();
    this.toastService.showSuccess('Carrito vaciado completamente');
    
    // Cerrar modal
    const modalElement = document.getElementById('limpiarCarritoModal');
    if (modalElement) {
      const modal = (window as any).bootstrap.Modal.getInstance(modalElement);
      if (modal) {
        modal.hide();
      }
    }
  }

  procederAlPago(): void {
    if (this.cartItems.length === 0) {
      this.toastService.showWarning('Tu carrito está vacío');
      return;
    }

    this.procesandoPago = true;

    // Simular validación
    setTimeout(() => {
      this.procesandoPago = false;
      this.router.navigate(['/checkout']);
    }, 1500);
  }

  // ==================== MÉTODOS DE CÁLCULO GENERALES ====================

  getTotalItems(): number {
    return this.cartService.getTotalItems();
  }

  getTotal(): number {
    return this.cartService.getTotal();
  }

  getServiceFee(): number {
    // Cargo por servicio según la configuración del sistema
    return this.tarifasService.cargoServicio(this.getTotal());
  }

  getTaxes(): number {
    // Impuestos según la configuración del sistema
    return this.tarifasService.impuestos(this.getTotal());
  }

  getFinalTotal(): number {
    return this.getTotal() + this.getServiceFee() + this.getTaxes();
  }

  // ==================== MÉTODOS ESPECÍFICOS POR TIPO ====================

  /**
   *   Verificar si hay películas en el carrito
   */
  tienePeliculas(): boolean {
    return this.cartItems.some(item => item.tipo === 'pelicula');
  }

  /**
   *   Verificar si hay productos del bar en el carrito
   */
  tieneProductosBar(): boolean {
    return this.cartItems.some(item => item.tipo === 'bar');
  }

  /**
   *   Obtener total de películas
   */
  getTotalPeliculas(): number {
    return this.cartItems
      .filter(item => item.tipo === 'pelicula')
      .reduce((total, item) => total + item.cantidad, 0);
  }

  /**
   *   Obtener total de productos del bar
   */
  getTotalProductosBar(): number {
    return this.cartItems
      .filter(item => item.tipo === 'bar')
      .reduce((total, item) => total + item.cantidad, 0);
  }

  /**
   *   Obtener subtotal de películas
   */
  getSubtotalPeliculas(): number {
    return this.cartItems
      .filter(item => item.tipo === 'pelicula')
      .reduce((total, item) => total + item.subtotal, 0);
  }

  /**
   *   Obtener subtotal de productos del bar
   */
  getSubtotalBar(): number {
    return this.cartItems
      .filter(item => item.tipo === 'bar')
      .reduce((total, item) => total + item.subtotal, 0);
  }

  // ==================== MÉTODOS AUXILIARES PARA EL TEMPLATE ====================

  /**
   *   Obtener nombre del item para mostrar
   */
  getItemDisplayName(item: CartItem): string {
    if (item.tipo === 'pelicula' && item.pelicula) {
      return item.pelicula.titulo;
    } else if (item.tipo === 'bar') {
      return item.nombre || item.barProduct?.nombre || 'Producto del bar';
    }
    return 'Item desconocido';
  }

  /**
   *   Obtener descripción del item
   */
  getItemDescription(item: CartItem): string {
    if (item.tipo === 'pelicula' && item.funcion) {
      return `${item.funcion.fecha} - ${item.funcion.hora} - ${item.funcion.sala}`;
    } else if (item.tipo === 'bar' && item.barOptions) {
      let description = '';
      
      if (item.barOptions.tamano) {
        description += `Tamaño: ${item.barOptions.tamano.nombre}`;
      }
      
      if (item.barOptions.extras && item.barOptions.extras.length > 0) {
        if (description) description += ' | ';
        description += `Extras: ${item.barOptions.extras.map(e => e.nombre).join(', ')}`;
      }
      
      return description;
    }
    return '';
  }

  // ==================== MÉTODOS EXISTENTES ====================

  formatearFecha(fecha: string): string {
    if (!fecha) return '';
    
    const fechaObj = new Date(fecha + 'T00:00:00');
    return fechaObj.toLocaleDateString('es-ES', {
      weekday: 'short',
      month: 'short',
      day: 'numeric'
    });
  }
}