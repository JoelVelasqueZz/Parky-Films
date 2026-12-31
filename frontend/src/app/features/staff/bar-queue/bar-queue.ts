import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';

import { rejectionReason } from '../../../core/http/api-error';
import { today } from '../../../shared/dates';
import { Toaster } from '../../../shared/toast/toaster';
import { BarOrder, BarOrderApi, BarOrderState, PurchaseScan, PurchaseScanResult } from '../../bar/bar-order-api';
import { QrScanner } from '../qr-scanner/qr-scanner';

const REFRESH = 10_000;

/** El paso que sigue a cada estado, y lo que dice su botón */
const NEXT: Partial<Record<BarOrderState, { estado: BarOrderState; texto: string }>> = {
  pagado: { estado: 'preparando', texto: 'Preparar' },
  preparando: { estado: 'listo', texto: 'Marcar listo' },
  listo: { estado: 'entregado', texto: 'Entregar' }
};

/** Qué dice cada compra leída y, si hace falta, qué hacer */
const SCAN_TEXT: Record<PurchaseScanResult, { title: string; icon: string; help?: string }> = {
  iniciado: { title: 'A preparar', icon: 'fa-circle-check' },
  preparando: { title: 'Ya se está preparando', icon: 'fa-clock' },
  listo: { title: 'Listo para entregar', icon: 'fa-bell' },
  entregado: { title: 'Ya se entregó', icon: 'fa-clone' },
  otro_dia: { title: 'No es para hoy', icon: 'fa-calendar' },
  pagado: { title: 'No es para hoy', icon: 'fa-calendar' },
  no_retirado: { title: 'Nadie lo retiró a tiempo', icon: 'fa-flag-checkered' },
  cancelado: { title: 'Compra cancelada', icon: 'fa-ban' },
  cancelada: { title: 'Compra cancelada', icon: 'fa-ban' },
  sin_snacks: {
    title: 'No tiene snacks',
    icon: 'fa-ticket',
    help: 'Esta compra es solo de entradas. Si compró snacks aparte, pide el QR de esa compra.'
  },
  falsa: { title: 'Código falso', icon: 'fa-triangle-exclamation', help: 'No es una compra de Parky Films.' }
};

/** Los pedidos del bar de hoy, agrupados por lo que falta hacer */
@Component({
  selector: 'app-bar-queue',
  templateUrl: './bar-queue.html',
  styleUrl: './bar-queue.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, RouterLink, QrScanner]
})
export class BarQueue {
  private readonly api = inject(BarOrderApi);
  private readonly toaster = inject(Toaster);

  protected readonly orders = signal<BarOrder[] | null>(null);
  protected readonly failed = signal(false);
  protected readonly busy = signal('');

  protected readonly code = new FormControl('', { nonNullable: true });
  protected readonly checking = signal(false);
  protected readonly scan = signal<PurchaseScan | null>(null);
  protected readonly scanError = signal('');
  /** El pedido leído, con el estado que tenga ahora en la lista */
  protected readonly scanned = computed(() => {
    const order = this.scan()?.pedido;
    return order && (this.orders()?.find(({ ordenId }) => ordenId === order.ordenId) ?? order);
  });

  protected readonly groups: { estado: BarOrderState; titulo: string }[] = [
    { estado: 'preparando', titulo: 'Por preparar' },
    { estado: 'listo', titulo: 'Listos para entregar' },
    { estado: 'pagado', titulo: 'Pagados, sin pedir todavía' },
    { estado: 'entregado', titulo: 'Entregados hoy' }
  ];
  protected readonly scanText = SCAN_TEXT;
  protected readonly next = NEXT;

  constructor() {
    this.load();
    const timer = setInterval(() => this.load(), REFRESH);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }

  protected load(): void {
    this.api.queue().subscribe({
      next: (orders) => {
        this.failed.set(false);
        this.orders.set(orders);
      },
      error: () => this.failed.set(true)
    });
  }

  protected search(text: string): void {
    const code = text.trim();
    if (!code || this.checking()) return;
    this.checking.set(true);
    this.scan.set(null);
    this.scanError.set('');
    this.api.scan(code).subscribe({
      next: (scan) => {
        this.checking.set(false);
        this.scan.set(scan);
        this.code.reset();
        this.load();
      },
      error: (error) => {
        this.checking.set(false);
        this.scanError.set(rejectionReason(error, 'No se pudo comprobar la compra. Inténtalo otra vez.'));
      }
    });
  }

  protected inState(estado: BarOrderState): BarOrder[] {
    return this.orders()?.filter((order) => order.estado === estado) ?? [];
  }

  /** Se quedó en preparación de un día anterior */
  protected late(order: BarOrder): boolean {
    return order.dia < today();
  }

  protected advance(order: BarOrder): void {
    const step = this.next[order.estado];
    if (!step || this.busy()) return;
    this.busy.set(order.ordenId);
    this.api.advance(order.ordenId, step.estado).subscribe({
      next: () => {
        this.busy.set('');
        if (this.scan()?.pedido?.ordenId === order.ordenId) this.scan.set(null);
        this.load();
      },
      error: (error) => {
        this.busy.set('');
        this.toaster.showError(rejectionReason(error, 'No se pudo cambiar el pedido'));
        this.load();
      }
    });
  }
}
