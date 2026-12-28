import { NgClass } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';

import { dateOnly } from '../../../shared/dates';
import { closeModal, openModal } from '../../../shared/modal';
import { Toaster } from '../../../shared/toast/toaster';
import { Order, OrderApi, OrderDetails, OrderStats } from '../../booking/order-api';

const PAGE_SIZE = 10;
const MODAL = 'orderDetailsModal';

const STATUS_TEXT: Record<Order['estado'], string> = {
  completada: 'Completada',
  pendiente: 'Pendiente',
  cancelada: 'Cancelada',
  reembolsada: 'Reembolsada'
};

/** Clase del sello de cada estado */
const STATUS_CLASS: Record<Order['estado'], string> = {
  completada: 'ok',
  pendiente: 'alerta',
  cancelada: 'mal',
  reembolsada: 'mal'
};

type DateRange = 'all' | 'today' | 'week' | 'month' | 'year';

/** Desde cuándo cuenta cada filtro de fecha */
function rangeStart(range: Exclude<DateRange, 'all'>): Date {
  const start = new Date();
  if (range === 'today') start.setHours(0, 0, 0, 0);
  if (range === 'week') start.setDate(start.getDate() - 7);
  if (range === 'month') start.setMonth(start.getMonth() - 1);
  if (range === 'year') start.setFullYear(start.getFullYear() - 1);
  return start;
}

const itemCount = (order: Order) => (order.totalEntradas || 0) + (order.totalProductosBar || 0);

const formatDate = (date: string) =>
  new Date(date).toLocaleDateString('es-ES', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });

const money = new Intl.NumberFormat('es-US', { style: 'currency', currency: 'USD' });

@Component({
  selector: 'app-order-history',
  templateUrl: './order-history.html',
  styleUrl: './order-history.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, FormsModule, NgClass]
})
export class OrderHistory implements OnInit {
  private orderApi = inject(OrderApi);
  private toaster = inject(Toaster);

  protected readonly orders = signal<Order[]>([]);
  protected readonly stats = signal<OrderStats | null>(null);
  protected readonly selected = signal<OrderDetails | null>(null);
  protected readonly loading = signal(true);
  protected readonly loadFailed = signal(false);
  protected readonly loadingDetails = signal(false);
  private readonly loadingMore = signal(false);
  private readonly page = signal(1);
  protected readonly hasMore = signal(false);

  protected readonly showFilters = signal(false);
  protected readonly status = signal('all');
  protected readonly method = signal('all');
  protected readonly range = signal<DateRange>('all');

  protected readonly filtered = computed(() => {
    const status = this.status();
    const method = this.method();
    const range = this.range();
    const since = range === 'all' ? null : rangeStart(range);

    return this.orders().filter(
      (order) =>
        (status === 'all' || order.estado === status) &&
        (method === 'all' || order.metodoPago.toLowerCase().includes(method)) &&
        (!since || new Date(order.fechaCreacion) >= since)
    );
  });

  protected readonly statusText = STATUS_TEXT;
  protected readonly statusClass = STATUS_CLASS;
  protected readonly itemCount = itemCount;
  protected readonly formatDate = formatDate;

  ngOnInit(): void {
    this.load();
    this.loadStats();
  }

  protected formatCurrency(amount: number): string {
    return money.format(amount);
  }

  protected showtimeDate(date: string | null): string {
    if (!date) return 'Fecha no disponible';
    return dateOnly(date).toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric' });
  }

  protected refresh(): void {
    this.orders.set([]);
    this.load();
    this.loadStats();
    this.toaster.showInfo('Datos actualizados');
  }

  protected loadMore(): void {
    if (this.hasMore() && !this.loadingMore()) this.load(this.page() + 1);
  }

  protected resetFilters(): void {
    this.status.set('all');
    this.method.set('all');
    this.range.set('all');
    this.showFilters.set(false);
    this.toaster.showInfo('Filtros limpiados');
  }

  protected view(orderId: string): void {
    this.loadingDetails.set(true);
    this.orderApi.getOrderById(orderId).subscribe((details) => {
      this.selected.set(details);
      this.loadingDetails.set(false);
      if (details) openModal(MODAL);
      else this.toaster.showError('No se pudieron cargar los detalles de la orden');
    });
  }

  protected closeDetails(): void {
    closeModal(MODAL);
    this.selected.set(null);
  }

  protected cancel(order: Order): void {
    const confirmed = confirm(
      `¿Estás seguro de que quieres cancelar la orden #${order.id.substring(0, 8)}?\n\n` +
        `Total: ${this.formatCurrency(order.total)}\n` +
        `Esta acción no se puede deshacer.`
    );
    if (!confirmed) return;

    this.orderApi.cancelOrder(order.id).subscribe((cancelled) => {
      if (cancelled) {
        this.toaster.showSuccess('Orden cancelada exitosamente');
        this.refresh();
      } else {
        this.toaster.showError('No se pudo cancelar la orden');
      }
    });
  }

  /** Descarga en CSV las compras que dejan ver los filtros */
  protected export(): void {
    const orders = this.filtered();
    if (orders.length === 0) {
      this.toaster.showWarning('No hay órdenes para exportar');
      return;
    }

    const headers = ['Fecha', 'ID Orden', 'Estado', 'Método de Pago', 'Items', 'Subtotal', 'Total'];
    const rows = orders.map((order) => [
      formatDate(order.fechaCreacion),
      order.id.substring(0, 8),
      STATUS_TEXT[order.estado],
      order.metodoPago,
      itemCount(order),
      order.subtotal.toFixed(2),
      order.total.toFixed(2)
    ]);
    const csv = [headers, ...rows].map((row) => row.join(',')).join('\n');

    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `historial-ordenes-${new Date().toISOString().split('T')[0]}.csv`;
    link.click();
    URL.revokeObjectURL(url);

    this.toaster.showSuccess('Historial exportado exitosamente');
  }

  private load(page = 1): void {
    this.loadFailed.set(false);
    (page === 1 ? this.loading : this.loadingMore).set(true);

    this.orderApi.getUserOrders(page, PAGE_SIZE).subscribe({
      next: (orders) => {
        this.orders.update((shown) => (page === 1 ? orders : [...shown, ...orders]));
        this.hasMore.set(orders.length === PAGE_SIZE);
        this.page.set(page);
        this.loading.set(false);
        this.loadingMore.set(false);
      },
      error: (error) => {
        console.error('Error cargando órdenes:', error);
        this.loadFailed.set(page === 1);
        this.loading.set(false);
        this.loadingMore.set(false);
        this.toaster.showError('Error al cargar el historial de órdenes');
      }
    });
  }

  private loadStats(): void {
    this.orderApi.getOrderStats().subscribe((stats) => this.stats.set(stats));
  }
}
