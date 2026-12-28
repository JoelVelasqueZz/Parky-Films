import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, of, throwError } from 'rxjs';
import { catchError, map } from 'rxjs/operators';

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

/** Datos para crear o cambiar una función */
export interface ShowtimeData {
  peliculaId: number;
  fecha: string;
  hora: string;
  sala: string;
  precio: number;
  formato?: string;
  asientosDisponibles?: number;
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

  /** Las funciones que ya empezaron solo se entregan al panel */
  getAll({ includeStarted = false } = {}): Observable<Showtime[]> {
    return this.list(this.url, includeStarted);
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

  delete(id: string): Observable<boolean> {
    return this.http.delete(`${this.url}/${id}`).pipe(
      map(() => true),
      catchError((error) => {
        console.error('Error al eliminar función:', error);
        return of(false);
      })
    );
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

  private list(url: string, includeStarted: boolean): Observable<Showtime[]> {
    const params = includeStarted ? { incluirPasadas: true } : undefined;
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
