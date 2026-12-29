import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { rejectionReason } from '../../../core/http/api-error';
import { today } from '../../../shared/dates';
import { Toaster } from '../../../shared/toast/toaster';
import { BAR_STATE_TEXT, BarOrder, BarOrderApi, BarOrderState } from '../../bar/bar-order-api';

const REFRESH = 10_000;

/** El paso que sigue a cada estado, y lo que dice su botón */
const NEXT: Partial<Record<BarOrderState, { estado: BarOrderState; texto: string }>> = {
  pagado: { estado: 'preparando', texto: 'Preparar' },
  preparando: { estado: 'listo', texto: 'Marcar listo' },
  listo: { estado: 'entregado', texto: 'Entregar' }
};

/** Los pedidos del bar de hoy, agrupados por lo que falta hacer */
@Component({
  selector: 'app-bar-queue',
  templateUrl: './bar-queue.html',
  styleUrl: './bar-queue.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink]
})
export class BarQueue {
  private readonly api = inject(BarOrderApi);
  private readonly toaster = inject(Toaster);

  protected readonly orders = signal<BarOrder[] | null>(null);
  protected readonly failed = signal(false);
  protected readonly busy = signal('');

  protected readonly groups: { estado: BarOrderState; titulo: string }[] = [
    { estado: 'preparando', titulo: 'Por preparar' },
    { estado: 'listo', titulo: 'Listos para entregar' },
    { estado: 'pagado', titulo: 'Pagados, sin pedir todavía' },
    { estado: 'entregado', titulo: 'Entregados hoy' }
  ];
  protected readonly next = NEXT;
  protected readonly stateText = BAR_STATE_TEXT;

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
