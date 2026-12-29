import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';

import { rejectionReason } from '../../../core/http/api-error';
import { dateOnly, today } from '../../../shared/dates';
import { BAR_STATE_CLASS, BAR_STATE_TEXT, BarOrder, BarOrderApi, PICKUP_RULE } from '../bar-order-api';

/** Cada cuánto se vuelve a preguntar cómo va el pedido */
const REFRESH = 10_000;

/** Adonde lleva el QR de la pantalla del bar: pide la preparación y muestra cómo va */
@Component({
  selector: 'app-pickup',
  templateUrl: './pickup.html',
  styleUrl: './pickup.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, RouterLink]
})
export class Pickup implements OnInit {
  private readonly api = inject(BarOrderApi);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  protected readonly orders = signal<BarOrder[] | null>(null);
  protected readonly failed = signal(false);
  protected readonly sending = signal(false);
  protected readonly problem = signal('');
  protected readonly code = new FormControl('', { nonNullable: true });

  protected readonly stateText = BAR_STATE_TEXT;
  protected readonly stateClass = BAR_STATE_CLASS;
  protected readonly rule = PICKUP_RULE;
  /** Hay algo pagado para hoy que todavía nadie prepara */
  protected readonly waiting = computed(() => this.orders()?.some((o) => o.estado === 'pagado' && o.dia === today()));

  constructor() {
    const timer = setInterval(() => this.load(), REFRESH);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }

  ngOnInit(): void {
    this.load();
    const scanned = this.route.snapshot.queryParamMap.get('codigo');
    if (!scanned) return;
    // Se quita de la dirección para que recargar no repita el pedido con un código viejo
    this.router.navigate([], { queryParams: {}, replaceUrl: true });
    this.send(scanned);
  }

  protected load(): void {
    this.api.mine().subscribe({
      next: (orders) => {
        this.failed.set(false);
        this.orders.set(orders);
      },
      error: () => this.failed.set(true)
    });
  }

  protected send(code = this.code.value): void {
    const codigo = code.trim().toUpperCase();
    if (!codigo || this.sending()) return;
    this.sending.set(true);
    this.problem.set('');
    this.api.request(codigo).subscribe({
      next: () => {
        this.sending.set(false);
        this.code.reset();
        this.load();
      },
      error: (error) => {
        this.sending.set(false);
        this.problem.set(rejectionReason(error, 'No pudimos pedir tu preparación. Inténtalo otra vez.'));
      }
    });
  }

  protected day(date: string): string {
    if (date === today()) return 'Para hoy';
    const text = dateOnly(date).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
    return `Para el ${text}`;
  }
}
