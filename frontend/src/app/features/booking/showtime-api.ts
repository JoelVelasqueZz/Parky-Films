import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, of, throwError } from 'rxjs';
import { catchError, map, shareReplay } from 'rxjs/operators';

import { environment } from '../../../environments/environment';
import { ApiResponse } from '../../core/http/api-response';
import { dateOnly } from '../../shared/dates';

export interface Showtime {
  id: string;
  peliculaId: number;
  fecha: string; // AAAA-MM-DD
  hora: string; // HH:mm
  sala: string;
  precio: number;
  asientosDisponibles: number;
  formato: string; // '2D', '3D', 'IMAX', '4DX', 'ScreenX'
  idioma: Language;
  /** De la película; sin valor si aún no se clasifica */
  clasificacion?: string | null;
  horaFin?: string;
  estado?: 'programada' | 'cancelada';
  activo: boolean;
  fechaCreacion: string;
  /** Las que le tocan. Solo al pedir una función */
  promociones?: { clave: string; nombre: string; resumen: string }[];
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

/** Datos para crear o cambiar una función */
export interface ShowtimeData {
  peliculaId: number;
  fecha: string;
  hora: string;
  sala: string;
  precio: number;
  formato?: string;
  idioma?: Language;
  asientosDisponibles?: number;
}

export type Language = 'doblada' | 'subtitulada' | 'original';

export const LANGUAGE_LABELS: Record<Language, string> = {
  doblada: 'Doblada',
  subtitulada: 'Subtitulada',
  original: 'Original'
};

/** Con tan pocos asientos conviene avisar. La app usa el mismo número */
export const FEW_SEATS = 10;

/** «Agotado», «Quedan 6» o nada si hay sitio de sobra */
export function seatsNotice(seats: number): string {
  if (seats <= 0) return 'Agotado';
  return seats > FEW_SEATS ? '' : seats === 1 ? 'Queda 1' : `Quedan ${seats}`;
}

/** Películas 15+ y 18+: no se venden entradas de niño */
export const isAdultsOnly = (rating: string | null | undefined): boolean => rating === '15+' || rating === '18+';

export interface CatalogItem {
  id: string;
  nombre: string;
  explicacion: string;
}

export interface Catalog {
  clasificaciones: CatalogItem[];
  formatos: CatalogItem[];
  idiomas: CatalogItem[];
}

/** Lo que se puede pedir a la cartelera. Un valor vacío no filtra */
export interface ShowtimeFilters {
  fecha?: string;
  formato?: string;
  idioma?: string;
  clasificacion?: string;
  horario?: string;
}

export const FILTER_NAMES = ['fecha', 'formato', 'idioma', 'clasificacion', 'horario'] as const;

export interface SuggestedPrice {
  base: number;
  descuento: number;
  precio: number;
}

export interface Seat {
  id: number;
  seatId: string; // fila y número: «C4»
  fila: string;
  numero: number;
  esVip: boolean;
  estaOcupado: boolean;
  /** Otra persona lo tiene apartado mientras paga */
  estaReservado: boolean;
  estaDeshabilitado: boolean;
  precio: number;
}

/** La API entrega los datos de la película sueltos junto a la función */
interface ShowtimeResponse extends Omit<Showtime, 'pelicula'> {
  peliculaTitulo?: string;
  peliculaPoster: string;
  peliculaGenero: string;
  peliculaRating: number | null;
  peliculaDuracion: string;
  peliculaDirector?: string;
  peliculaSinopsis?: string;
}

export const isPastShowtime = (showtime: Showtime): boolean =>
  new Date(`${showtime.fecha}T${showtime.hora}`) < new Date();

export const formatPrice = (price: number): string => `$${price.toFixed(2)}`;

/** «jueves, 7 de enero de 2027» */
export const formatShowtimeDate = (date: string): string =>
  dateOnly(date).toLocaleDateString('es-EC', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });

@Injectable({ providedIn: 'root' })
export class ShowtimeApi {
  private http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/functions`;

  private catalog?: Observable<Catalog>;

  /** Las funciones que ya empezaron solo se entregan al panel */
  getAll({
    includeStarted = false,
    filters = {}
  }: { includeStarted?: boolean; filters?: ShowtimeFilters } = {}): Observable<Showtime[]> {
    return this.list(this.url, includeStarted, filters);
  }

  /** Clasificaciones, formatos e idiomas con su explicación. Se pide una vez */
  getCatalog(): Observable<Catalog> {
    this.catalog ??= this.http.get<ApiResponse<Catalog>>(`${this.url}/catalog`).pipe(
      map(({ data }) => data),
      catchError((error) => {
        console.error('Error al obtener el catálogo:', error);
        this.catalog = undefined;
        return of({ clasificaciones: [], formatos: [], idiomas: [] });
      }),
      shareReplay(1)
    );
    return this.catalog;
  }

  /** Precio que el servidor propone para un formato en una fecha */
  getPrice(fecha: string, formato: string): Observable<SuggestedPrice | null> {
    return this.http.get<ApiResponse<SuggestedPrice>>(`${this.url}/price`, { params: { fecha, formato } }).pipe(
      map(({ data }) => data),
      catchError(() => of(null))
    );
  }

  getByMovie(movieId: number, { includeStarted = false } = {}): Observable<Showtime[]> {
    return this.list(`${this.url}/movie/${movieId}`, includeStarted);
  }

  getById(id: string): Observable<Showtime | null> {
    return this.http.get<ApiResponse<ShowtimeResponse>>(`${this.url}/${id}`).pipe(
      map(({ data }) => toShowtime(data)),
      catchError((error) => {
        console.error('Error al obtener función:', error);
        return of(null);
      })
    );
  }

  /** `null` si no se pudieron cargar */
  getSeats(showtimeId: string): Observable<Seat[] | null> {
    return this.http.get<ApiResponse<Seat[]>>(`${this.url}/${showtimeId}/seats`).pipe(
      map(({ data }) => data),
      catchError((error) => {
        console.error('Error al obtener asientos:', error);
        return of(null);
      })
    );
  }

  create(data: ShowtimeData): Observable<boolean> {
    const body = { ...data, formato: data.formato || '2D', asientosDisponibles: data.asientosDisponibles || 50 };
    return this.save(this.http.post(this.url, body), 'Error al crear función:');
  }

  update(id: string, data: Partial<ShowtimeData>): Observable<boolean> {
    return this.save(this.http.put(`${this.url}/${id}`, data), 'Error al actualizar función:');
  }

  /** Devuelve cuántas compras se reembolsaron */
  cancel(id: string, motivo: string): Observable<{ compras: number; reembolsadas: number }> {
    return this.http
      .post<ApiResponse<{ compras: number; reembolsadas: number }>>(`${this.url}/${id}/cancel`, { motivo })
      .pipe(map(({ data }) => data));
  }

  reschedule(
    id: string,
    change: { fecha: string; hora: string; sala: string; motivo: string }
  ): Observable<{ compras: number }> {
    return this.http
      .post<ApiResponse<{ compras: number }>>(`${this.url}/${id}/reschedule`, change)
      .pipe(map(({ data }) => data));
  }

  delete(id: string): Observable<boolean> {
    return this.save(this.http.delete(`${this.url}/${id}`), 'Error al eliminar función:');
  }

  /** El error llega a quien guarda, que muestra el motivo que da la API */
  private save(request: Observable<unknown>, message: string): Observable<boolean> {
    return request.pipe(
      map(() => true),
      catchError((error) => {
        console.error(message, error);
        return throwError(() => error);
      })
    );
  }

  private list(url: string, includeStarted: boolean, filters: ShowtimeFilters = {}): Observable<Showtime[]> {
    const params: Record<string, string> = includeStarted ? { incluirPasadas: 'true' } : {};
    for (const [name, value] of Object.entries(filters)) if (value) params[name] = value;
    return this.http.get<ApiResponse<ShowtimeResponse[]>>(url, { params }).pipe(
      map(({ data }) => data.map(toShowtime)),
      catchError((error) => {
        console.error('Error al obtener funciones:', error);
        return of([]);
      })
    );
  }
}

/** Agrupa los datos de la película */
function toShowtime(response: ShowtimeResponse): Showtime {
  const {
    peliculaTitulo,
    peliculaPoster,
    peliculaGenero,
    peliculaRating,
    peliculaDuracion,
    peliculaDirector,
    peliculaSinopsis,
    ...showtime
  } = response;

  return {
    ...showtime,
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
