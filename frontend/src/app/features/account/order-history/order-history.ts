import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';

import { rejectionReason } from '../../../core/http/api-error';
import { Confirmer } from '../../../shared/confirm/confirmer';
import { csvBlob } from '../../../shared/csv';
import { downloadFile } from '../../../shared/download';
import { formatDateTime, today } from '../../../shared/dates';
import { closeModal, openModal } from '../../../shared/modal';
import { ImageFallback } from '../../../shared/poster';
import { Toaster } from '../../../shared/toast/toaster';
import { Cancellation, Order, OrderApi, OrderDetails, OrderKind, OrderStats } from '../../booking/order-api';
import { OrderDetail } from '../../booking/order-detail/order-detail';
import { STATUS_CLASS, STATUS_TEXT, methodText, refundText } from '../../booking/order-labels';
import { TicketStore, shortDate } from '../../booking/ticket-store';
import { PointsApi } from '../../rewards/points-api';

const PAGE_SIZE = 10;
const MODAL = 'orderDetailsModal';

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

const money = new Intl.NumberFormat('es-US', { style: 'currency', currency: 'USD' });

@Component({
  selector: 'app-order-history',
  templateUrl: './order-history.html',
  styleUrl: './order-history.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, FormsModule, OrderDetail, ImageFallback]
})
export class OrderHistory implements OnInit {
  private orderApi = inject(OrderApi);
  private toaster = inject(Toaster);
  private tickets = inject(TicketStore);
  private confirmer = inject(Confirmer);
  private pointsApi = inject(PointsApi);

  protected readonly orders = signal<Order[]>([]);
  protected readonly stats = signal<OrderStats | null>(null);
  protected readonly selected = signal<OrderDetails | null>(null);
  protected readonly loading = signal(true);
  protected readonly loadFailed = signal(false);
  protected readonly loadingDetails = signal(false);
  protected readonly cancelling = signal(false);
  private readonly loadingMore = signal(false);
  private readonly page = signal(1);
  protected readonly hasMore = signal(false);

  protected readonly kinds: { id: OrderKind | undefined; label: string }[] = [
    { id: undefined, label: 'Todas' },
    { id: 'entradas', label: 'Entradas' },
    { id: 'bar', label: 'Bar' }
  ];
  protected readonly kind = signal<OrderKind | undefined>(undefined);

  protected readonly showFilters = signal(false);
  /** El estado lo filtra el servidor: así salen todas las de ese estado, no solo las ya cargadas */
  protected readonly status = signal<Order['estado'] | 'all'>('all');
  protected readonly method = signal('all');
  protected readonly range = signal<DateRange>('all');

  protected readonly filtered = computed(() => {
    const method = this.method();
    const range = this.range();
    const since = range === 'all' ? null : rangeStart(range);

    return this.orders().filter(
      (order) =>
        (method === 'all' || order.metodoPago.toLowerCase().includes(method)) &&
        (!since || new Date(order.fechaCreacion) >= since)
    );
  });

  protected readonly statusText = STATUS_TEXT;
  protected readonly statusClass = STATUS_CLASS;
  protected readonly methodText = methodText;
  protected readonly refundText = refundText;
  protected readonly shortDate = shortDate;
  protected readonly formatDate = formatDateTime;

  ngOnInit(): void {
    this.load();
    this.loadStats();
  }

  protected formatCurrency(amount: number): string {
    return money.format(amount);
  }

  protected refresh(): void {
    this.orders.set([]);
    this.reload();
    this.toaster.showInfo('Datos actualizados');
  }

  protected loadMore(): void {
    if (this.hasMore() && !this.loadingMore()) this.load(this.page() + 1);
  }

  protected show(kind: OrderKind | undefined): void {
    if (kind === this.kind()) return;
    this.kind.set(kind);
    this.load();
  }

  protected filterByStatus(status: Order['estado'] | 'all'): void {
    if (status === this.status()) return;
    this.status.set(status);
    this.load(1, true);
  }

  protected resetFilters(): void {
    this.filterByStatus('all');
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

  /** Muestra lo que se devuelve y, si la persona acepta, cancela */
  protected cancel(order: Order): void {
    this.cancelling.set(true);
    this.orderApi.getCancellation(order.id).subscribe({
      next: async (preview) => {
        if (!preview.permitida) {
          this.toaster.showWarning(preview.motivo ?? 'Esta compra ya no se puede cancelar');
          this.cancelling.set(false);
          return;
        }
        const accepted = await this.confirmer.ask({
          title: `¿Cancelar la orden #${order.id.substring(0, 8)}?`,
          lines: this.cancellationLines(preview),
          accept: 'Cancelar compra',
          reject: 'Conservar compra'
        });
        if (accepted) this.confirmCancel(order, preview);
        else this.cancelling.set(false);
      },
      error: (error) => this.cancelFailed(error)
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
      formatDateTime(order.fechaCreacion),
      order.id.substring(0, 8),
      STATUS_TEXT[order.estado],
      methodText(order.metodoPago),
      itemCount(order),
      order.subtotal.toFixed(2),
      order.total.toFixed(2)
    ]);
    downloadFile(csvBlob([headers, ...rows]), `historial-ordenes-${today()}.csv`);

    this.toaster.showSuccess('Historial exportado exitosamente');
  }

  private cancellationLines(preview: Cancellation): string[] {
    const { reembolso, puntosDevueltos, puntosRetirados, puntosFaltantes } = preview;
    return [
      reembolso > 0 ? `Te devolvemos ${this.formatCurrency(reembolso)} (${methodText(preview.metodoPago)}).` : '',
      puntosDevueltos > 0 ? `Vuelven a tu saldo ${puntosDevueltos} puntos que usaste.` : '',
      puntosRetirados > 0 ? `Se quitan ${puntosRetirados} puntos que ganaste con esta compra.` : '',
      puntosFaltantes > 0
        ? `Ya gastaste ${puntosFaltantes} de esos puntos: se restaron ${this.formatCurrency(puntosFaltantes / 100)} del reembolso.`
        : '',
      'Tus asientos quedan libres y no se puede deshacer.'
    ].filter(Boolean);
  }

  private confirmCancel(order: Order, preview: Cancellation): void {
    this.orderApi.cancelOrder(order.id, preview.reembolso).subscribe({
      next: ({ reembolsoEstado }) => {
        this.cancelling.set(false);
        this.toaster.showSuccess(
          reembolsoEstado === 'pendiente'
            ? 'Compra cancelada. El reembolso está en camino.'
            : 'Compra cancelada correctamente'
        );
        this.pointsApi.getUserPoints().subscribe();
        this.tickets.load().subscribe();
        this.reload();
      },
      error: (error) => this.cancelFailed(error)
    });
  }

  private cancelFailed(error: unknown): void {
    this.cancelling.set(false);
    this.toaster.showError(rejectionReason(error, 'No se pudo cancelar la compra. Inténtalo otra vez.'));
  }

  /** Respondió a un cambio de horario desde el detalle */
  protected afterAnswer(): void {
    this.closeDetails();
    this.tickets.load().subscribe();
    this.reload();
  }

  private reload(): void {
    this.load();
    this.loadStats();
  }

  /** `quiet` deja la página en su sitio: el filtro que se está usando no desaparece mientras carga */
  private load(page = 1, quiet = false): void {
    this.loadFailed.set(false);
    if (!quiet) (page === 1 ? this.loading : this.loadingMore).set(true);

    const kind = this.kind();
    const status = this.status();
    this.orderApi.getUserOrders(page, PAGE_SIZE, kind, status === 'all' ? undefined : status).subscribe({
      next: ({ orders, hasMore }) => {
        if (kind !== this.kind() || status !== this.status()) return; // Llegó tarde: ya se eligió otra cosa
        this.orders.update((shown) => (page === 1 ? orders : [...shown, ...orders]));
        this.hasMore.set(hasMore);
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
