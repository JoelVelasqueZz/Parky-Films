import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { forkJoin } from 'rxjs';

import { timeAgo } from '../../../../shared/dates';
import { Toaster } from '../../../../shared/toast/toaster';
import { NO_METRICS, SystemAlert, SystemApi, SystemMetrics } from '../../system-api';

const REFRESH_EVERY = 2 * 60 * 1000;

/** Alertas pendientes y cifras del día */
@Component({
  selector: 'app-system-alerts',
  templateUrl: './system-alerts.html',
  styleUrls: ['../dashboard-shared.css', './system-alerts.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CurrencyPipe]
})
export class SystemAlerts {
  private readonly api = inject(SystemApi);
  private readonly destroyRef = inject(DestroyRef);
  private readonly toaster = inject(Toaster);

  protected readonly metrics = signal<SystemMetrics>(NO_METRICS);
  protected readonly alerts = signal<SystemAlert[]>([]);
  protected readonly timeAgo = timeAgo;

  constructor() {
    this.load();
    this.api.testTriggers().pipe(takeUntilDestroyed()).subscribe();
    const timer = setInterval(() => this.load(), REFRESH_EVERY);
    this.destroyRef.onDestroy(() => clearInterval(timer));
  }

  load(): void {
    forkJoin({ metrics: this.api.getMetrics(), alerts: this.api.getAlerts(5, false) })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(({ metrics, alerts }) => {
        this.metrics.set(metrics);
        this.alerts.set(alerts);
      });
  }

  protected showAll(): void {
    this.api.getAlerts(50).subscribe((alerts) => {
      this.alerts.set(alerts);
      const list = alerts
        .map((item) => `${item.severidad.toUpperCase()}: ${item.tipo.replace('_', ' ')} - ${item.mensaje}`)
        .join('\n\n');
      alert(`🚨 ALERTAS DEL SISTEMA (${alerts.length}):\n\n${list}`);
    });
  }

  protected markAll(): void {
    this.markAsReviewed(
      this.alerts().map((item) => item.id),
      (count) => `${count} alertas marcadas como revisadas`
    );
  }

  protected markOne(id: number): void {
    this.markAsReviewed([id], () => 'Alerta marcada como revisada');
  }

  private markAsReviewed(ids: number[], message: (count: number) => string): void {
    this.api.markAsReviewed(ids).subscribe((count) => {
      if (count === 0) return;
      this.alerts.update((alerts) => alerts.filter((item) => !ids.includes(item.id)));
      this.load();
      this.toaster.showSuccess(message(count));
    });
  }
}
