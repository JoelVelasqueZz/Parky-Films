import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, of, throwError } from 'rxjs';
import { map, catchError } from 'rxjs/operators';
import { environment } from '../../../environments/environment';
import { soloDia } from '../../shared/dates';

@Injectable({
  providedIn: 'root'
})
export class ShowtimeApi {
  private http = inject(HttpClient);

  //   URL construida de forma segura
  private readonly API_URL: string;

  constructor() {
    //  CONSTRUCCIÓN SEGURA DE URL
    this.API_URL = this.buildApiUrl();
  }

  //  Construir URL de API de forma segura
  private buildApiUrl(): string {
    if (!environment.apiUrl) {
      throw new Error('API URL no configurada en environment');
    }

    let baseUrl = environment.apiUrl.trim();
    if (baseUrl.endsWith('/')) {
      baseUrl = baseUrl.slice(0, -1);
    }

    return baseUrl; // No agregamos /functions aquí porque se agrega en cada método
  }

  // ==================== MÉTODOS PÚBLICOS ====================

  /**
   *   Obtener todas las funciones
   */
  getAllFunctions(): Observable<FuncionCine[]> {
    return this.getList(`${this.API_URL}/functions`);
  }

  /**
   *   Obtener funciones por película
   */
  getFunctionsByMovie(peliculaId: number): Observable<FuncionCine[]> {
    return this.getList(`${this.API_URL}/functions/movie/${peliculaId}`);
  }

  /**
   *   Obtener función por ID
   */
  getFunctionById(funcionId: string): Observable<FuncionCine | null> {
    return this.http.get<{ data: any }>(`${this.API_URL}/functions/${funcionId}`).pipe(
      map(({ data }) => this.convertApiToLocal(data)),
      catchError((error) => {
        console.error('Error al obtener función:', error);
        return of(null);
      })
    );
  }

  // ==================== MÉTODOS ADMIN ====================

  /**
   *   Crear nueva función (solo admin)
   */
  createFunction(funcionData: CreateFunctionData): Observable<boolean> {
    const body = {
      peliculaId: funcionData.peliculaId,
      fecha: funcionData.fecha,
      hora: funcionData.hora,
      sala: funcionData.sala,
      precio: funcionData.precio,
      formato: funcionData.formato || '2D',
      asientosDisponibles: funcionData.asientosDisponibles || 50
    };

    return this.http.post(`${this.API_URL}/functions`, body).pipe(
      map(() => true),
      catchError((error) => {
        console.error('Error al crear función:', error);
        return throwError(() => error);
      })
    );
  }

  /**
   *   Actualizar función (solo admin)
   */
  updateFunction(funcionId: string, funcionData: Partial<CreateFunctionData>): Observable<boolean> {
    return this.http.put(`${this.API_URL}/functions/${funcionId}`, funcionData).pipe(
      map(() => true),
      catchError((error) => {
        console.error('Error al actualizar función:', error);
        return throwError(() => error);
      })
    );
  }

  /**
   *   Eliminar función (solo admin)
   */
  deleteFunction(funcionId: string): Observable<boolean> {
    return this.http.delete(`${this.API_URL}/functions/${funcionId}`).pipe(
      map(() => true),
      catchError((error) => {
        console.error('Error al eliminar función:', error);
        return of(false);
      })
    );
  }

  // ==================== MÉTODOS DE ASIENTOS ====================

  /**
   *   Obtener asientos de una función; null si no se pudieron cargar
   */
  getSeatsForFunction(funcionId: string): Observable<any[] | null> {
    return this.http.get<{ data: any[] }>(`${this.API_URL}/functions/${funcionId}/seats`).pipe(
      map(({ data }) => data),
      catchError((error) => {
        console.error('Error al obtener asientos:', error);
        return of(null);
      })
    );
  }

  private getList(url: string): Observable<FuncionCine[]> {
    return this.http.get<{ data: any[] }>(url).pipe(
      map(({ data }) => data.map((func) => this.convertApiToLocal(func))),
      catchError((error) => {
        console.error('Error al obtener funciones:', error);
        return of([]);
      })
    );
  }

  /**
   * Agrupa los datos de la película que la API entrega junto a la función
   */
  private convertApiToLocal(apiFunc: any): FuncionCine {
    const {
      peliculaTitulo,
      peliculaPoster,
      peliculaGenero,
      peliculaRating,
      peliculaDuracion,
      peliculaDirector,
      peliculaSinopsis,
      ...funcion
    } = apiFunc;

    return {
      ...funcion,
      pelicula: peliculaTitulo
        ? {
            titulo: peliculaTitulo,
            poster: peliculaPoster,
            genero: peliculaGenero,
            rating: peliculaRating ?? 0,
            duracion: peliculaDuracion,
            director: peliculaDirector,
            sinopsis: peliculaSinopsis
          }
        : undefined
    };
  }

  // ==================== MÉTODOS UTILITARIOS ====================

  /**
   * Verificar si una función es pasada
   */
  isPastFunction(funcion: FuncionCine): boolean {
    const funcionDateTime = new Date(`${funcion.fecha}T${funcion.hora}`);
    return funcionDateTime < new Date();
  }

  /**
   * Formatear precio para mostrar
   */
  formatPrice(precio: number): string {
    return `$${precio.toFixed(2)}`;
  }

  /**
   * Formatear fecha para mostrar
   */
  formatDateForDisplay(fecha: string): string {
    return soloDia(fecha).toLocaleDateString('es-EC', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    });
  }
}

// ==================== INTERFACES ====================

export interface FuncionCine {
  id: string;
  peliculaId: number;
  fecha: string; // YYYY-MM-DD
  hora: string; // HH:mm
  sala: string;
  precio: number;
  asientosDisponibles: number;
  formato: string; // '2D', '3D', 'IMAX', '4DX'
  activo: boolean;
  fechaCreacion: string;
  pelicula?: {
    titulo: string;
    poster: string;
    genero: string;
    rating: number;
    duracion: string;
    director?: string;
    sinopsis?: string;
  };
}

export interface CreateFunctionData {
  peliculaId: number;
  fecha: string; // YYYY-MM-DD
  hora: string; // HH:mm
  sala: string;
  precio: number;
  formato?: string; // Opcional, default '2D'
  asientosDisponibles?: number; // Opcional, default 50
}
