import { Component, OnInit, ChangeDetectionStrategy } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AuthSession, Usuario } from '../../../core/auth/auth-session';
import { UserApi, HistorialItem, HistoryOptions } from '../user-api';
import { Toaster } from '../../../shared/toast/toaster';

@Component({
  selector: 'app-activity-history',
  templateUrl: './activity-history.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrls: ['./activity-history.css'],
  imports: [RouterLink]
})
export class ActivityHistory implements OnInit {
  currentUser: Usuario | null = null;
  historial: HistorialItem[] = [];
  loading: boolean = true;
  filtroTipo: string = 'todas';
  filtroFecha: string = 'todas';

  // Para paginación
  itemsPorPagina: number = 10;
  paginaActual: number = 1;
  hasMore: boolean = false;

  constructor(
    public authService: AuthSession,
    private userService: UserApi,
    private router: Router,
    private toastService: Toaster
  ) {}

  ngOnInit(): void {
    this.currentUser = this.authService.getCurrentUser();
    this.loadHistorial();
  }

  /**
   *   Cargar historial desde API
   */
  loadHistorial(): void {
    if (!this.currentUser) {
      this.loading = false;
      return;
    }

    this.loading = true;

    // Construir opciones de filtro
    const options: HistoryOptions = {
      limit: this.itemsPorPagina,
      offset: (this.paginaActual - 1) * this.itemsPorPagina,
      tipoAccion: this.filtroTipo === 'todas' ? undefined : (this.filtroTipo as 'vista' | 'comprada')
    };

    // Agregar filtros de fecha
    if (this.filtroFecha !== 'todas') {
      const { fechaDesde, fechaHasta } = this.getFechaRange(this.filtroFecha);
      options.fechaDesde = fechaDesde;
      options.fechaHasta = fechaHasta;
    }

    this.userService.getUserHistory(options).subscribe({
      next: (historial) => {
        if (this.paginaActual === 1) {
          this.historial = historial;
        } else {
          this.historial = [...this.historial, ...historial];
        }

        this.hasMore = historial.length === this.itemsPorPagina;
        this.loading = false;
      },
      error: (error) => {
        console.error('Error al cargar historial:', error);
        this.historial = [];
        this.loading = false;
        this.toastService.showError('Error al cargar historial');
      }
    });
  }
  /**
   *   Obtener rango de fechas según filtro
   */
  private getFechaRange(filtro: string): { fechaDesde?: string; fechaHasta?: string } {
    const hoy = new Date();
    let fechaDesde: Date | undefined;

    switch (filtro) {
      case 'hoy':
        fechaDesde = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
        break;
      case 'semana':
        fechaDesde = new Date(hoy.getTime() - 7 * 24 * 60 * 60 * 1000);
        break;
      case 'mes':
        fechaDesde = new Date(hoy.getTime() - 30 * 24 * 60 * 60 * 1000);
        break;
      default:
        return {};
    }

    return {
      fechaDesde: fechaDesde?.toISOString().split('T')[0],
      fechaHasta: hoy.toISOString().split('T')[0]
    };
  }

  /**
   *   Usar filtros con recarga desde API
   */
  get historialFiltrado(): HistorialItem[] {
    // Ya no necesitamos filtrar aquí porque la API hace el filtrado
    return this.historial;
  }

  get historialPaginado(): HistorialItem[] {
    // La paginación ya viene desde la API
    return this.historial;
  }

  get totalPaginas(): number {
    // Para scroll infinito, no necesitamos páginas específicas
    return this.hasMore ? this.paginaActual + 1 : this.paginaActual;
  }

  verPelicula(peliculaId: number): void {
    //   Agregar al historial automáticamente
    if (this.currentUser) {
      const pelicula = this.historial.find((h) => h.peliculaId === peliculaId);
      if (pelicula) {
        this.userService
          .addToHistory(this.currentUser.id, {
            peliculaId: pelicula.peliculaId,
            titulo: pelicula.titulo,
            poster: pelicula.poster,
            genero: pelicula.genero,
            anio: pelicula.anio,
            fechaVista: new Date().toISOString(),
            tipoAccion: 'vista'
          })
          .subscribe({
            error: (error) => {
              console.error('Error al agregar al historial:', error);
            }
          });
      }
    }

    this.router.navigate(['/movie', peliculaId]);
  }

  /**
   *   Limpiar historial usando API
   */
  clearHistory(): void {
    if (!this.currentUser) return;

    if (confirm('¿Estás seguro de que quieres eliminar todo tu historial?')) {
      this.userService.clearHistory(this.currentUser.id).subscribe({
        next: (success) => {
          if (success) {
            this.historial = [];
            this.paginaActual = 1;
            this.hasMore = false;
            this.toastService.showSuccess('Historial eliminado correctamente');
          } else {
            this.toastService.showError('Error al eliminar el historial');
          }
        },
        error: (error) => {
          console.error('Error al limpiar historial:', error);
          this.toastService.showError('Error al eliminar el historial');
        }
      });
    }
  }

  /**
   *   Cambiar página (ahora recarga desde API)
   */
  cambiarPagina(pagina: number): void {
    if (pagina >= 1 && pagina <= this.totalPaginas) {
      this.paginaActual = pagina;
      this.loadHistorial();
    }
  }

  /**
   *   Filtrar por tipo (recarga desde API)
   */
  filtrarPorTipo(tipo: string): void {
    this.filtroTipo = tipo;
    this.paginaActual = 1;
    this.loadHistorial();
  }

  /**
   *   Filtrar por fecha (recarga desde API)
   */
  filtrarPorFecha(fecha: string): void {
    this.filtroFecha = fecha;
    this.paginaActual = 1;
    this.loadHistorial();
  }

  getTimeAgo(fechaVista: string): string {
    const fecha = new Date(fechaVista);
    const ahora = new Date();
    const diffMs = ahora.getTime() - fecha.getTime();
    const diffMinutes = Math.floor(diffMs / (1000 * 60));
    const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
    const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

    if (diffMinutes < 60) {
      return diffMinutes <= 1 ? 'Hace un momento' : `Hace ${diffMinutes} minutos`;
    } else if (diffHours < 24) {
      return diffHours === 1 ? 'Hace 1 hora' : `Hace ${diffHours} horas`;
    } else if (diffDays < 7) {
      return diffDays === 1 ? 'Ayer' : `Hace ${diffDays} días`;
    } else {
      return fecha.toLocaleDateString('es-ES');
    }
  }

  getTipoText(tipo: string): string {
    switch (tipo) {
      case 'vista':
        return 'Vista';
      case 'comprada':
        return 'Comprada';
      default:
        return tipo;
    }
  }
}
