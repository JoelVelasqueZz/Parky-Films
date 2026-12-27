import { Component,OnInit,OnDestroy,ChangeDetectionStrategy } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { OrderService,Order,OrderDetails,OrderStats } from '../../services/order.service';
import { AuthService } from '../../services/auth.service';
import { ToastService } from '../../services/toast.service';
import { ReactiveFormsModule, FormsModule } from '@angular/forms';
import { NgClass } from '@angular/common';

@Component({
    selector: 'app-order-history',
    templateUrl: './order-history.component.html',
    changeDetection: ChangeDetectionStrategy.Eager,
    styleUrls: ['./order-history.component.css'],
    imports: [RouterLink, ReactiveFormsModule, FormsModule, NgClass]
})
export class OrderHistoryComponent implements OnInit, OnDestroy {
  orders: Order[] = [];
  stats: OrderStats | null = null;
  selectedOrder: OrderDetails | null = null;
  
  // Estados
  loading: boolean = true;
  loadingStats: boolean = true;
  loadingOrderDetails: boolean = false;
  loadingMore: boolean = false;
  
  // Paginación
  currentPage: number = 1;
  itemsPerPage: number = 10;
  hasMoreOrders: boolean = false;
  totalOrders: number = 0;
  
  // Filtros
  filterStatus: string = 'all';
  filterPaymentMethod: string = 'all';
  filterDateRange: string = 'all';
  showFilters: boolean = false;

  // Suscripciones
  private subscriptions = new Subscription();

  constructor(
    private orderService: OrderService,
    private authService: AuthService,
    private toastService: ToastService,
    private router: Router
  ) {}

  ngOnInit(): void {
    if (!this.authService.isLoggedIn()) {
      this.toastService.showWarning('Debes iniciar sesión para ver tu historial');
      this.router.navigate(['/login']);
      return;
    }
    
    this.loadInitialData();
  }

  ngOnDestroy(): void {
    this.subscriptions.unsubscribe();
  }

  // ==================== INICIALIZACIÓN ====================

  private loadInitialData(): void {
    this.loadOrders();
    this.loadStats();
  }

  // ==================== CARGAR DATOS ====================

  errorCarga = false;

  loadOrders(page: number = 1): void {
    this.errorCarga = false;
    if (page === 1) {
      this.loading = true;
    } else {
      this.loadingMore = true;
    }
    
    this.subscriptions.add(
      this.orderService.getUserOrders(page, this.itemsPerPage).subscribe({
        next: (orders: Order[]) => {
          if (page === 1) {
            this.orders = orders;
          } else {
            this.orders = [...this.orders, ...orders];
          }
          
          this.hasMoreOrders = orders.length === this.itemsPerPage;
          this.currentPage = page;
          this.totalOrders = this.orders.length;
          
          if (page === 1) {
            this.loading = false;
          } else {
            this.loadingMore = false;
          }
          
        },
        error: (error) => {
          console.error('Error cargando órdenes:', error);
          this.errorCarga = page === 1;
          this.loading = false;
          this.loadingMore = false;
          this.toastService.showError('Error al cargar el historial de órdenes');
        }
      })
    );
  }

  loadStats(): void {
    this.loadingStats = true;
    
    this.subscriptions.add(
      this.orderService.getOrderStats().subscribe({
        next: (stats) => {
          this.stats = stats;
          this.loadingStats = false;
        },
        error: (error) => {
          console.error('Error cargando estadísticas:', error);
          this.loadingStats = false;
          this.stats = {
            totalOrdenes: 0,
            ordenesCompletadas: 0,
            ordenesPendientes: 0,
            ordenesCanceladas: 0,
            totalIngresos: 0,
            ticketPromedio: 0
          };
        }
      })
    );
  }

  loadMoreOrders(): void {
    if (this.hasMoreOrders && !this.loadingMore) {
      this.loadOrders(this.currentPage + 1);
    }
  }

  // ==================== GESTIÓN DE ÓRDENES ====================

  viewOrderDetails(orderId: string): void {
    this.loadingOrderDetails = true;
    
    this.subscriptions.add(
      this.orderService.getOrderById(orderId).subscribe({
        next: (orderDetails) => {
          this.selectedOrder = orderDetails;
          this.loadingOrderDetails = false;
          
          if (orderDetails) {
            this.showOrderModal();
          } else {
            this.toastService.showError('No se pudieron cargar los detalles de la orden');
          }
        },
        error: (error) => {
          console.error('Error cargando detalles de orden:', error);
          this.loadingOrderDetails = false;
          this.toastService.showError('Error al cargar los detalles de la orden');
        }
      })
    );
  }

  cancelOrder(orderId: string): void {
    const order = this.orders.find(o => o.id === orderId);
    
    if (!order) {
      this.toastService.showError('Orden no encontrada');
      return;
    }

    if (!this.canCancelOrder(order)) {
      this.toastService.showWarning('Esta orden no se puede cancelar');
      return;
    }

    const confirmed = confirm(
      `¿Estás seguro de que quieres cancelar la orden #${orderId.substring(0, 8)}?\n\n` +
      `Total: ${this.formatCurrency(order.total)}\n` +
      `Esta acción no se puede deshacer.`
    );

    if (confirmed) {
      this.subscriptions.add(
        this.orderService.cancelOrder(orderId).subscribe({
          next: (success) => {
            if (success) {
              this.toastService.showSuccess('Orden cancelada exitosamente');
              this.refreshData();
            } else {
              this.toastService.showError('No se pudo cancelar la orden');
            }
          },
          error: (error) => {
            console.error('Error cancelando orden:', error);
            this.toastService.showError('Error al cancelar la orden');
          }
        })
      );
    }
  }

  // ==================== MÉTODOS DE FILTRADO ====================

  getFilteredOrders(): Order[] {
    let filtered = [...this.orders];
    
    // Filtro por estado
    if (this.filterStatus !== 'all') {
      filtered = filtered.filter(order => order.estado === this.filterStatus);
    }
    
    // Filtro por método de pago
    if (this.filterPaymentMethod !== 'all') {
      filtered = filtered.filter(order => 
        order.metodo_pago.toLowerCase().includes(this.filterPaymentMethod.toLowerCase())
      );
    }
    
    // Filtro por rango de fechas
    if (this.filterDateRange !== 'all') {
      const now = new Date();
      let startDate = new Date();
      
      switch (this.filterDateRange) {
        case 'today':
          startDate.setHours(0, 0, 0, 0);
          break;
        case 'week':
          startDate.setDate(now.getDate() - 7);
          break;
        case 'month':
          startDate.setMonth(now.getMonth() - 1);
          break;
        case 'year':
          startDate.setFullYear(now.getFullYear() - 1);
          break;
      }
      
      filtered = filtered.filter(order => 
        new Date(order.fecha_creacion) >= startDate
      );
    }
    
    return filtered;
  }

  resetFilters(): void {
    this.filterStatus = 'all';
    this.filterPaymentMethod = 'all';
    this.filterDateRange = 'all';
    this.showFilters = false;
    this.toastService.showInfo('Filtros limpiados');
  }

  toggleFilters(): void {
    this.showFilters = !this.showFilters;
  }

  // ==================== MÉTODOS AUXILIARES ====================

  formatDate(dateString: string): string {
    return this.orderService.formatDate(dateString);
  }

  formatCurrency(amount: number): string {
    return this.orderService.formatCurrency(amount);
  }

  // Clase del sello de estado (sistema de diseño)
  getSelloClase(status: string): string {
    switch (status) {
      case 'completada': return 'ok';
      case 'pendiente': return 'alerta';
      case 'cancelada':
      case 'reembolsada': return 'mal';
      default: return '';
    }
  }

  getStatusText(status: string): string {
    return this.orderService.getStatusText(status);
  }

  canCancelOrder(order: Order): boolean {
    return this.orderService.canCancelOrder(order);
  }

  getTotalItems(order: Order): number {
    return this.orderService.getTotalItems(order);
  }

  // ==================== MÉTODOS PARA MODAL ====================

  showOrderModal(): void {
    const modalElement = document.getElementById('orderDetailsModal');
    if (modalElement) {
      const modal = new (window as any).bootstrap.Modal(modalElement);
      modal.show();
    }
  }

  closeOrderModal(): void {
    const modalElement = document.getElementById('orderDetailsModal');
    if (modalElement) {
      const modal = (window as any).bootstrap.Modal.getInstance(modalElement);
      if (modal) {
        modal.hide();
      }
    }
    this.selectedOrder = null;
  }

  // ==================== MÉTODOS DE NAVEGACIÓN ====================

  goToMovies(): void {
    this.router.navigate(['/movies']);
  }

  goToBar(): void {
    this.router.navigate(['/bar']);
  }

  // ==================== MÉTODOS PARA EXPORTAR ====================

  exportOrderHistory(): void {
    const filteredOrders = this.getFilteredOrders();
    
    if (filteredOrders.length === 0) {
      this.toastService.showWarning('No hay órdenes para exportar');
      return;
    }

    try {
      const csvHeaders = [
        'Fecha', 'ID Orden', 'Estado', 'Método de Pago', 
        'Items', 'Subtotal', 'Total'
      ];
      
      const csvData = filteredOrders.map(order => [
        this.formatDate(order.fecha_creacion),
        order.id.substring(0, 8),
        this.getStatusText(order.estado),
        order.metodo_pago,
        this.getTotalItems(order).toString(),
        order.subtotal.toFixed(2),
        order.total.toFixed(2)
      ]);

      const csvContent = [csvHeaders, ...csvData]
        .map(row => row.join(','))
        .join('\n');

      // Crear y descargar archivo
      const blob = new Blob([csvContent], { type: 'text/csv' });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `historial-ordenes-${new Date().toISOString().split('T')[0]}.csv`;
      link.click();
      window.URL.revokeObjectURL(url);

      this.toastService.showSuccess('Historial exportado exitosamente');
    } catch (error) {
      console.error('Error al exportar:', error);
      this.toastService.showError('Error al exportar el historial');
    }
  }

  hasMovieItems(order: OrderDetails): boolean {
    return order.items_peliculas && order.items_peliculas.length > 0;
  }

  hasBarItems(order: OrderDetails): boolean {
    return order.items_bar && order.items_bar.length > 0;
  }

  // ==================== TRACKBY FUNCTIONS ====================

  trackByOrderId(index: number, order: Order): string {
    return order.id;
  }

  // ==================== MÉTODO PARA REFRESCAR DATOS ====================

  refreshData(): void {
    this.currentPage = 1;
    this.orders = [];
    this.loadOrders();
    this.loadStats();
    this.toastService.showInfo('Datos actualizados');
  }
}