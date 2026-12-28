import { CurrencyPipe, SlicePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';

import { timeAgo } from '../../../shared/dates';
import { Toaster } from '../../../shared/toast/toaster';
import { AdminApi, AdminStats, BarStats } from '../admin-api';
import { ReportDownloads } from './report-downloads/report-downloads';
import { SystemAlerts } from './system-alerts/system-alerts';

const REFRESH_EVERY = 5 * 60 * 1000;

const NO_STATS: AdminStats = {
  totalPeliculas: 0,
  totalUsuarios: 0,
  totalVentas: 0,
  ingresosMes: 0,
  usuariosActivos: 0,
  peliculasPopulares: [],
  ventasRecientes: [],
  generosMasPopulares: [],
  actividadReciente: []
};

const NO_BAR_STATS: BarStats = {
  totalProductos: 0,
  productosDisponibles: 0,
  productosNoDisponibles: 0,
  totalCombos: 0,
  totalCategorias: 0,
  precioPromedio: 0,
  precioMinimo: 0,
  precioMaximo: 0,
  ahorroTotalCombos: 0,
  productosPorCategoria: [],
  productosPopularesBar: []
};

interface ActivityEntry {
  descripcion: string;
  fecha: string;
  monto?: number;
}

/** Resumen del cine: cifras, bar, películas, actividad y ventas */
@Component({
  selector: 'app-admin-dashboard',
  templateUrl: './admin-dashboard.html',
  styleUrls: ['./dashboard-shared.css', './admin-dashboard.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CurrencyPipe, ReportDownloads, RouterLink, SlicePipe, SystemAlerts]
})
export class AdminDashboard {
  private readonly api = inject(AdminApi);
  private readonly toaster = inject(Toaster);
  private readonly destroyRef = inject(DestroyRef);
  private readonly systemAlerts = viewChild.required(SystemAlerts);

  protected readonly stats = signal<AdminStats>(NO_STATS);
  protected readonly barStats = signal<BarStats>(NO_BAR_STATS);
  protected readonly loading = signal(true);
  protected readonly loadError = signal(false);
  protected readonly errorDetail = signal('');
  protected readonly barError = signal(false);
  protected readonly hasData = signal(false);
  protected readonly refreshingActivity = signal(false);
  protected readonly updatedAt = signal(new Date().toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' }));
  protected readonly timeAgo = timeAgo;

  protected readonly topProducts = computed(() => this.barStats().productosPopularesBar.slice(0, 5));

  /** Lo último que pasó en el cine, mezclado con las ventas del bar */
  protected readonly activity = computed<ActivityEntry[]>(() => {
    const barSales = (this.barStats().ventasSimuladasBar ?? []).slice(0, 5).map((sale) => ({
      descripcion: `${sale.cliente} compró ${sale.cantidad}x ${sale.producto}`,
      fecha: sale.fecha,
      monto: sale.total
    }));

    return [...this.stats().actividadReciente, ...barSales]
      .sort((a, b) => new Date(b.fecha).getTime() - new Date(a.fecha).getTime())
      .slice(0, 8);
  });

  constructor() {
    this.load();
    const timer = setInterval(() => this.load(true), REFRESH_EVERY);
    this.destroyRef.onDestroy(() => clearInterval(timer));
  }

  private load(silent = false): void {
    if (!silent) {
      this.loading.set(true);
      this.loadError.set(false);
    }
    this.loadBarStats();

    this.api
      .getStats()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (stats) => {
          this.stats.set(stats);
          this.hasData.set(stats.totalUsuarios > 0 || stats.totalPeliculas > 0);
          this.loading.set(false);
          this.loadError.set(false);
          this.updatedAt.set(new Date().toLocaleTimeString('es-ES'));
        },
        error: (error: HttpErrorResponse) => this.showLoadError(error)
      });
  }

  private showLoadError(error: HttpErrorResponse): void {
    console.error('Error al cargar estadísticas:', error);
    this.loading.set(false);
    this.loadError.set(true);
    this.hasData.set(false);

    if (error.status === 0) {
      this.errorDetail.set('Error de conexión - Backend no disponible');
      this.toaster.showError('Backend no disponible en localhost:3100');
      setTimeout(() => {
        this.toaster.showInfo(`
        Soluciones posibles:
        1. Verificar que el backend esté ejecutándose: npm run backend
        2. Comprobar que PostgreSQL esté activo: npm run db:up
        3. Revisar la URL de la API: http://localhost:3100
      `);
      }, 2000);
    } else if (error.status === 404) {
      this.errorDetail.set('Error 404 - Ruta API no encontrada');
      this.toaster.showError('Ruta /api/admin/stats no encontrada');
    } else {
      this.errorDetail.set(`Error ${error.status || 'desconocido'}`);
      this.toaster.showError(`Error: ${error.message}`);
    }
  }

  private loadBarStats(): void {
    this.api
      .getBarStats()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (stats) => {
          this.barStats.set(stats);
          this.barError.set(false);
        },
        error: (error) => {
          console.error('Error al obtener estadísticas del bar:', error);
          this.barStats.set(NO_BAR_STATS);
          this.barError.set(true);
        }
      });
  }

  private reload(): void {
    this.api.invalidateCache();
    this.load();
    this.systemAlerts().load();
  }

  protected refreshAll(): void {
    this.toaster.showInfo('Actualizando todas las estadísticas y sistema de auditoría...');
    this.reload();
  }

  protected retry(): void {
    this.toaster.showInfo('Reintentando cargar datos...');
    this.reload();
  }

  protected refreshActivity(): void {
    this.refreshingActivity.set(true);
    this.api.invalidateCache();
    this.loadBarStats();

    this.api.getStats().subscribe({
      next: ({ actividadReciente }) => {
        this.stats.update((stats) => ({ ...stats, actividadReciente }));
        this.refreshingActivity.set(false);
        this.toaster.showSuccess('Actividad actualizada');
      },
      error: (error) => {
        console.error('Error al refrescar actividad:', error);
        this.refreshingActivity.set(false);
        this.toaster.showError('Error al actualizar actividad');
      }
    });
  }

  protected checkConnection(): void {
    this.toaster.showInfo('Verificando conexión con el backend...');

    this.api.isAvailable().subscribe((available) => {
      if (available) {
        this.toaster.showSuccess('Conexión con backend exitosa');
        this.load();
        return;
      }
      this.toaster.showWarning('Backend no responde correctamente');
      setTimeout(() => {
        this.toaster.showInfo(`
        Para solucionar:
        1. Abrir terminal en la carpeta del proyecto
        2. Ejecutar: npm run backend
        3. Verificar PostgreSQL: npm run db:up
        4. Comprobar http://localhost:3100
      `);
      }, 1000);
    });
  }

  protected showDataStatus(): void {
    this.toaster.showInfo('Verificando estado del sistema...');

    this.api.getStats().subscribe({
      next: (stats) => {
        this.toaster.showInfo(`
          📊 Estado del Sistema:
          • Películas: ${stats.totalPeliculas}
          • Usuarios: ${stats.totalUsuarios}
          • Ventas: ${stats.totalVentas}
          • Fuente: Base de datos
          • Última actualización: ${new Date().toLocaleTimeString()}
        `);
      },
      error: (error) => {
        console.error('Error verificando estado:', error);
        this.toaster.showError('Error al verificar estado del sistema');
      }
    });
  }
}
