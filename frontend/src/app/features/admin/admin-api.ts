import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, of } from 'rxjs';
import { catchError, map, tap } from 'rxjs/operators';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../../core/http/api-response';

export interface AdminStats {
  totalPeliculas: number;
  totalUsuarios: number;
  totalVentas: number;
  ingresosMes: number;
  usuariosActivos: number;
  peliculasPopulares: PopularMovie[];
  ventasRecientes: RecentSale[];
  generosMasPopulares: GenreStats[];
  actividadReciente: RecentActivity[];
  ratingPromedio?: number;
  totalGeneros?: number;
  ordenesCompletadas?: number;
  ordenesPendientes?: number;
  ordenesCanceladas?: number;
  ingresosTotales?: number;
  ticketPromedio?: number;
  totalFavoritas?: number;
}

export interface PopularMovie {
  titulo: string;
  vistas: number;
  rating: number;
  genero: string;
}

export interface RecentSale {
  id: string;
  usuario: string;
  pelicula: string;
  fecha: string;
  total: number;
  estado: 'completada' | 'pendiente' | 'cancelada';
  entradas: number;
}

export interface GenreStats {
  genero: string;
  cantidad: number;
  porcentaje: number;
}

export interface RecentActivity {
  tipo: 'registro' | 'compra' | 'pelicula_agregada' | 'orden' | 'usuario' | 'favorita';
  descripcion: string;
  fecha: string;
  icono: string;
  color: string;
}

export interface BarStats {
  totalProductos: number;
  productosDisponibles: number;
  productosNoDisponibles: number;
  totalCombos: number;
  totalCategorias: number;
  precioPromedio: number;
  precioMinimo: number;
  precioMaximo: number;
  ahorroTotalCombos: number;
  productosPorCategoria: BarCategoryStats[];
  productosPopularesBar: PopularBarProduct[];
  ventasSimuladasBar?: SimulatedBarSale[];
  tendenciasBar?: BarTrends;
}

export interface BarCategoryStats {
  categoria: string;
  cantidad: number;
  disponibles: number;
  combos: number;
  precioPromedio: number;
  precioMinimo: number;
  precioMaximo: number;
  porcentaje: number;
}

export interface PopularBarProduct {
  nombre: string;
  categoria: string;
  precio: number;
  esCombo: boolean;
  disponible: boolean;
  ventasSimuladas: number;
  ingresoSimulado: number;
}

export interface SimulatedBarSale {
  id: string;
  producto: string;
  categoria: string;
  cantidad: number;
  precioUnitario: number;
  total: number;
  fecha: string;
  esCombo: boolean;
  cliente: string;
  metodoPago: string;
}

export interface BarTrends {
  ventasUltimos7Dias: number;
  ingresoUltimos7Dias: number;
  ventasUltimos30Dias: number;
  ingresoUltimos30Dias: number;
  productoMasVendido: string;
  categoriaMasPopular: string;
  promedioVentaDiaria: number;
  promedioIngresoDiario: number;
}

export type ReportKind = 'ventas' | 'bar' | 'usuarios' | 'peliculas' | 'combinado' | 'ejecutivo';

const CACHE_DURATION = 5 * 60 * 1000;

interface Cached<T> {
  data: T;
  at: number;
}

/** Cifras y reportes del panel. Las cifras se reutilizan cinco minutos */
@Injectable({ providedIn: 'root' })
export class AdminApi {
  private readonly http = inject(HttpClient);
  private readonly url = environment.apiUrl;

  private stats?: Cached<AdminStats>;
  private barStats?: Cached<BarStats>;

  getStats(): Observable<AdminStats> {
    if (this.isFresh(this.stats)) return of(this.stats.data);
    return this.get<AdminStats>('stats').pipe(tap((data) => (this.stats = { data, at: Date.now() })));
  }

  getBarStats(): Observable<BarStats> {
    if (this.isFresh(this.barStats)) return of(this.barStats.data);
    return this.get<BarStats>('bar-stats').pipe(tap((data) => (this.barStats = { data, at: Date.now() })));
  }

  /** Para que la próxima consulta vuelva al servidor */
  invalidateCache(): void {
    this.stats = undefined;
    this.barStats = undefined;
  }

  isAvailable(): Observable<boolean> {
    return this.http.get(`${this.url}/health`).pipe(
      map(() => true),
      catchError(() => of(false))
    );
  }

  getReport(kind: ReportKind): Observable<Blob> {
    return this.http.get(`${this.url}/reports/${kind}?formato=pdf`, { responseType: 'blob' });
  }

  private get<T>(path: string): Observable<T> {
    return this.http.get<ApiResponse<T>>(`${this.url}/admin/${path}`).pipe(map(({ data }) => data));
  }

  private isFresh<T>(entry: Cached<T> | undefined): entry is Cached<T> {
    return !!entry && Date.now() - entry.at < CACHE_DURATION;
  }
}
