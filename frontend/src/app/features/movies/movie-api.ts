import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, of } from 'rxjs';
import { catchError, map } from 'rxjs/operators';

import { environment } from '../../../environments/environment';
import { ApiResponse } from '../../core/http/api-response';
import { ShowtimeFilters } from '../booking/showtime-api';

export interface Movie {
  id?: number; // Sin valor mientras no se ha guardado
  titulo: string;
  sinopsis: string;
  poster: string;
  fechaEstreno: string;
  estudio: string;
  genero: string;
  anio: number;
  duracion: string;
  rating: number;
  director: string;
  trailer?: string;
  duracionMinutos?: number | null;
  clasificacion?: string | null;
  /** La pone el servidor: se vende antes del estreno o está en sus primeros 7 días */
  etiqueta?: 'preventa' | 'estreno' | null;
}

@Injectable({ providedIn: 'root' })
export class MovieApi {
  private http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/movies`;

  getAll(filters: ShowtimeFilters = {}): Observable<Movie[]> {
    const query = new URLSearchParams(Object.entries(filters).filter(([, value]) => value)).toString();
    return this.list(query ? `${this.url}?${query}` : this.url, 'Error al obtener películas:');
  }

  search(term: string): Observable<Movie[]> {
    return this.list(`${this.url}/search?q=${encodeURIComponent(term)}`, 'Error en búsqueda:');
  }

  getById(id: number): Observable<Movie | null> {
    return this.http.get<ApiResponse<Movie>>(`${this.url}/${id}`).pipe(
      map(({ data }) => withRating(data)),
      catchError((error) => {
        console.error('Error al obtener película:', error);
        return of(null);
      })
    );
  }

  /** Si no se pueden calcular, las mejor valoradas */
  getRecommendations(): Observable<Movie[]> {
    return this.http.get<ApiResponse<Movie[]>>(`${this.url}/recommendations`).pipe(
      map(({ data }) => data.map(withRating)),
      catchError((error) => {
        console.error('Error al obtener recomendaciones:', error);
        return this.getAll().pipe(
          map((movies) =>
            movies
              .filter((movie) => movie.rating >= 7)
              .sort((a, b) => b.rating - a.rating)
              .slice(0, 8)
          )
        );
      })
    );
  }

  create(movie: Partial<Movie>): Observable<unknown> {
    return this.http.post(this.url, toPayload(movie));
  }

  update(id: number, movie: Partial<Movie>): Observable<unknown> {
    return this.http.put(`${this.url}/${id}`, toPayload(movie));
  }

  delete(id: number): Observable<unknown> {
    return this.http.delete(`${this.url}/${id}`);
  }

  validate(movie: Partial<Movie>): { valid: boolean; errors: string[] } {
    const errors: string[] = [];

    if (!movie.titulo?.trim()) errors.push('El título es requerido');
    if (!movie.director?.trim()) errors.push('El director es requerido');
    if (!movie.sinopsis?.trim()) errors.push('La sinopsis es requerida');
    if (!movie.genero?.trim()) errors.push('El género es requerido');
    if (!movie.anio || movie.anio < 1900 || movie.anio > new Date().getFullYear() + 5) {
      errors.push('El año debe ser válido');
    }
    if (!movie.rating || movie.rating < 0 || movie.rating > 10) errors.push('El rating debe estar entre 0 y 10');
    if (!movie.poster?.trim()) errors.push('La URL del poster es requerida');
    if (!movie.fechaEstreno?.trim()) errors.push('La fecha de estreno es requerida');
    if (!movie.duracion?.trim()) errors.push('La duración es requerida');

    return { valid: errors.length === 0, errors };
  }

  /** Una lista vacía si falla */
  private list(url: string, message: string): Observable<Movie[]> {
    return this.http.get<ApiResponse<Movie[]>>(url).pipe(
      map(({ data }) => data.map(withRating)),
      catchError((error) => {
        console.error(message, error);
        return of([]);
      })
    );
  }
}

const withRating = (movie: Movie): Movie => ({ ...movie, rating: movie.rating ?? 0 });

/** Solo los campos que la API admite al guardar */
const toPayload = (movie: Partial<Movie>): Partial<Movie> => {
  const { titulo, sinopsis, poster, fechaEstreno, estudio, genero, anio, duracion, rating, director, trailer } = movie;
  const { clasificacion } = movie;
  return {
    titulo,
    sinopsis,
    poster,
    fechaEstreno,
    estudio,
    genero,
    anio,
    duracion,
    rating,
    director,
    trailer,
    clasificacion
  };
};
