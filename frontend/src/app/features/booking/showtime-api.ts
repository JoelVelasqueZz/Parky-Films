import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable,of,throwError } from 'rxjs';
import { map,catchError } from 'rxjs/operators';
import { environment } from '../../../environments/environment';

@Injectable({
  providedIn: 'root'
})
export class FunctionService {
  //   URL construida de forma segura
  private readonly API_URL: string;

  constructor(private http: HttpClient) {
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
    const url = `${this.API_URL}/functions`;

    return this.http.get<any>(url).pipe(
      map(response => {
        //  MANEJO INTELIGENTE DE RESPUESTA
        let functions: any[] = [];
        
        if (Array.isArray(response)) {
          functions = response;
        } else if (response && response.data && Array.isArray(response.data)) {
          functions = response.data;
        } else {
          console.warn('Formato de respuesta inesperado:', response);
          functions = [];
        }
        
        return functions.map((func: any) => this.convertApiToLocal(func));
      }),
      catchError(error => {
        console.error('Error al obtener funciones:', error);
        console.error('URL que falló:', url);
        
        //  LOG DE DIAGNÓSTICO
        if (error.status === 0) {
          console.error('CONEXIÓN RECHAZADA - Verificar backend y CORS');
        }
        
        return of([]);
      })
    );
  }

  /**
   *   Obtener funciones por película
   */
  getFunctionsByMovie(peliculaId: number): Observable<FuncionCine[]> {
    const url = `${this.API_URL}/functions/movie/${peliculaId}`;

    return this.http.get<any>(url).pipe(
      map(response => {
        //  MANEJO INTELIGENTE DE RESPUESTA
        let functions: any[] = [];
        
        if (Array.isArray(response)) {
          functions = response;
        } else if (response && response.data && Array.isArray(response.data)) {
          functions = response.data;
        } else {
          functions = [];
        }
        
        return functions.map((func: any) => this.convertApiToLocal(func));
      }),
      catchError(error => {
        console.error('Error al obtener funciones por película:', error);
        console.error('URL que falló:', url);
        return of([]);
      })
    );
  }

  /**
   *   Obtener función por ID
   */
  getFunctionById(funcionId: string): Observable<FuncionCine | null> {
    const url = `${this.API_URL}/functions/${funcionId}`;

    return this.http.get<any>(url).pipe(
      map(response => {
        if (response && response.success && response.data) {
          return this.convertApiToLocal(response.data);
        } else if (response && !response.success) {
          console.warn('Función no encontrada o inactiva');
          return null;
        } else if (response) {
          // Si la respuesta es directamente los datos
          return this.convertApiToLocal(response);
        }
        
        return null;
      }),
      catchError(error => {
        console.error('Error al obtener función:', error);
        console.error('URL que falló:', url);
        return of(null);
      })
    );
  }

  // ==================== MÉTODOS ADMIN ====================

  /**
   *   Crear nueva función (solo admin)
   */
  createFunction(funcionData: CreateFunctionData): Observable<boolean> {
    const url = `${this.API_URL}/functions`;
    
    const body = {
      peliculaId: funcionData.peliculaId,
      fecha: funcionData.fecha,
      hora: funcionData.hora,
      sala: funcionData.sala,
      precio: funcionData.precio,
      formato: funcionData.formato || '2D',
      asientosDisponibles: funcionData.asientosDisponibles || 50
    };

    return this.http.post<any>(url, body).pipe(
      map(response => {
        if (response && response.success) {
          return true;
        } else if (response && response.id) {
          // Si la respuesta no tiene 'success' pero sí 'id', probablemente fue exitosa
          return true;
        }
        
        console.warn('Respuesta inesperada al crear función:', response);
        return false;
      }),
      catchError(error => {
        console.error('Error al crear función:', error);
        return throwError(() => error);
      })
    );
  }

  /**
   *   Actualizar función (solo admin)
   */
  updateFunction(funcionId: string, funcionData: Partial<CreateFunctionData>): Observable<boolean> {
    const url = `${this.API_URL}/functions/${funcionId}`;

    return this.http.put<any>(url, funcionData).pipe(
      map(response => {
        if (response && response.success) {
          return true;
        } else if (response && !response.hasOwnProperty('success')) {
          // Si no hay campo 'success', asumir que fue exitosa
          return true;
        }
        
        return false;
      }),
      catchError(error => {
        console.error('Error al actualizar función:', error);
        return throwError(() => error);
      })
    );
  }

  /**
   *   Eliminar función (solo admin)
   */
  deleteFunction(funcionId: string): Observable<boolean> {
    const url = `${this.API_URL}/functions/${funcionId}`;

    return this.http.delete<any>(url).pipe(
      map(response => {
        if (response && response.success) {
          return true;
        } else if (response && !response.hasOwnProperty('success')) {
          // Si no hay campo 'success', asumir que fue exitosa
          return true;
        }
        
        return false;
      }),
      catchError(error => {
        console.error('Error al eliminar función:', error);
        console.error('URL que falló:', url);
        return of(false);
      })
    );
  }

  // ==================== MÉTODOS DE ASIENTOS ====================

  /**
   *   Obtener asientos de una función
   */
  getSeatsForFunction(funcionId: string): Observable<any> {
    const url = `${this.API_URL}/functions/${funcionId}/seats`;

    return this.http.get<any>(url).pipe(
      map(response => {
        if (response && response.success) {
          return response;
        } else if (Array.isArray(response)) {
          // Si la respuesta es directamente un array de asientos
          return { success: true, data: response };
        } else if (response) {
          // Si hay datos pero sin estructura success
          return { success: true, data: response.data || response };
        }
        
        return { success: false, data: [] };
      }),
      catchError(error => {
        console.error('Error al obtener asientos:', error);
        console.error('URL que falló:', url);
        return of({ success: false, data: [] });
      })
    );
  }

  /**
   * Convertir función de API a formato local
   */
  private convertApiToLocal(apiFunc: any): FuncionCine {
    return {
      id: apiFunc.id,
      peliculaId: apiFunc.pelicula_id,
      fecha: this.formatDateFromAPI(apiFunc.fecha),
      hora: this.formatTimeFromAPI(apiFunc.hora),
      sala: apiFunc.sala,
      precio: parseFloat(apiFunc.precio.toString()),
      asientosDisponibles: apiFunc.asientos_disponibles,
      formato: apiFunc.formato,
      activo: apiFunc.activo,
      fechaCreacion: apiFunc.fecha_creacion,
      
      // Información de la película (si está disponible)
      pelicula: apiFunc.pelicula_titulo ? {
        titulo: apiFunc.pelicula_titulo,
        poster: apiFunc.pelicula_poster,
        genero: apiFunc.pelicula_genero,
        rating: parseFloat(apiFunc.pelicula_rating?.toString() || '0'),
        duracion: apiFunc.pelicula_duracion,
        director: apiFunc.pelicula_director,
        sinopsis: apiFunc.pelicula_sinopsis
      } : undefined
    };
  }

  /**
   * Formatear fecha desde API (YYYY-MM-DDTHH:mm:ss.sssZ -> YYYY-MM-DD)
   */
  private formatDateFromAPI(dateString: string): string {
    return new Date(dateString).toISOString().split('T')[0];
  }

  /**
   * Formatear hora desde API (HH:mm:ss -> HH:mm)
   */
  private formatTimeFromAPI(timeString: string): string {
    return timeString.substring(0, 5); // Tomar solo HH:mm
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
    // 'YYYY-MM-DD' se interpreta como UTC y en Ecuador (UTC-5) retrocede un día: se fija al mediodía local.
    const solo = /^\d{4}-\d{2}-\d{2}$/.test(fecha) ? fecha + 'T12:00:00' : fecha;
    return new Date(solo).toLocaleDateString('es-EC', {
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
  fecha: string;        // YYYY-MM-DD
  hora: string;         // HH:mm
  sala: string;
  precio: number;
  asientosDisponibles: number;
  formato: string;      // '2D', '3D', 'IMAX', '4DX'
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
  fecha: string;        // YYYY-MM-DD
  hora: string;         // HH:mm
  sala: string;
  precio: number;
  formato?: string;     // Opcional, default '2D'
  asientosDisponibles?: number; // Opcional, default 50
}