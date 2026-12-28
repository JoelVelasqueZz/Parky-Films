import { ChangeDetectionStrategy, Component, computed, inject, signal, WritableSignal } from '@angular/core';
import { Observable } from 'rxjs';

import { Toaster } from '../../../shared/toast/toaster';
import { ActivityLog, ErrorLog, LogApi, OrderLog, SystemStats, UserLog } from './log-api';
import { formatLogDate, formatMoney, timeSince } from './log-format';
import { saveLogsReport } from './logs-report';

type Section = 'activity' | 'orders' | 'users' | 'errors';

const LIMIT = 20;

/** Registros del sistema: actividad, órdenes, usuarios y alertas */
@Component({
  selector: 'app-admin-logs',
  templateUrl: './admin-logs.html',
  styleUrls: ['./admin-logs.css'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AdminLogs {
  private readonly logApi = inject(LogApi);
  private readonly toaster = inject(Toaster);

  protected readonly tabs: { id: Section; label: string; icon: string }[] = [
    { id: 'activity', label: 'Actividad Reciente', icon: 'fa-stream' },
    { id: 'orders', label: 'Logs de Órdenes', icon: 'fa-shopping-cart' },
    { id: 'users', label: 'Logs de Usuarios', icon: 'fa-users' },
    { id: 'errors', label: 'Logs de Errores', icon: 'fa-exclamation-triangle' }
  ];

  protected readonly section = signal<Section>('activity');
  protected readonly loading = signal(true);
  protected readonly activity = signal<ActivityLog[]>([]);
  protected readonly orders = signal<OrderLog[]>([]);
  protected readonly users = signal<UserLog[]>([]);
  protected readonly errors = signal<ErrorLog[]>([]);
  private readonly stats = signal<SystemStats | null>(null);

  protected readonly formatDate = formatLogDate;
  protected readonly formatMoney = formatMoney;
  protected readonly timeSince = timeSince;

  protected readonly cards = computed(() => {
    const stats = this.stats();
    if (!stats) return [];
    return [
      { label: 'Usuarios Activos', value: stats.usuariosActivos, icon: 'fa-users', color: 'text-success' },
      { label: 'Órdenes Hoy', value: stats.ordenesHoy, icon: 'fa-shopping-cart', color: 'text-primary' },
      { label: 'Pendientes', value: stats.ordenesPendientes, icon: 'fa-clock', color: 'text-warning' },
      { label: 'Ingresos Hoy', value: formatMoney(stats.ingresosHoy), icon: 'fa-dollar-sign', color: 'text-success' },
      { label: 'Películas Activas', value: stats.peliculasActivas, icon: 'fa-film', color: 'text-info' },
      { label: 'Funciones Activas', value: stats.funcionesActivas, icon: 'fa-calendar', color: 'text-secondary' }
    ];
  });

  constructor() {
    this.load();
  }

  protected showSection(section: Section): void {
    this.section.set(section);
    this.load();
  }

  /** Trae las cifras del sistema y los registros de la pestaña abierta */
  protected load(): void {
    this.loading.set(true);
    this.logApi.getSystemStats().subscribe({
      next: (stats) => this.stats.set(stats),
      error: (error) => console.error('Error al cargar estadísticas:', error)
    });

    switch (this.section()) {
      case 'activity':
        this.fetch(this.logApi.getRecentActivity(LIMIT), this.activity, 'Actividad reciente cargada', 'actividad');
        break;
      case 'orders':
        this.fetch(this.logApi.getOrderLogs(LIMIT), this.orders, 'Logs de órdenes cargados', 'logs de órdenes');
        break;
      case 'users':
        this.fetch(this.logApi.getUserLogs(LIMIT), this.users, 'Logs de usuarios cargados', 'logs de usuarios');
        break;
      case 'errors':
        this.fetch(this.logApi.getErrorLogs(), this.errors, 'Logs de errores cargados', 'logs de errores');
        break;
    }
  }

  private fetch<T>(request: Observable<T>, target: WritableSignal<T>, done: string, subject: string): void {
    request.subscribe({
      next: (entries) => {
        target.set(entries);
        this.toaster.showSuccess(done);
        this.loading.set(false);
      },
      error: (error) => {
        console.error(`Error al cargar ${subject}:`, error);
        this.toaster.showError(`Error de conexión al cargar ${subject}`);
        this.loading.set(false);
      }
    });
  }

  protected levelColor(level: string): string {
    if (level === 'error') return 'danger';
    return level === 'warning' ? 'warning' : 'info';
  }

  protected exportPdf(): void {
    try {
      saveLogsReport({ stats: this.stats(), activity: this.activity(), orders: this.orders(), users: this.users() });
      this.toaster.showSuccess('Reporte PDF generado y descargado exitosamente');
    } catch (error) {
      console.error('Error al generar PDF:', error);
      this.toaster.showError('Error al generar el reporte PDF');
    }
  }
}
