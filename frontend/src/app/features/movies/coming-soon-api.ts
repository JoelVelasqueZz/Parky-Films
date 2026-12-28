import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, of } from 'rxjs';
import { catchError, map } from 'rxjs/operators';

import { environment } from '../../../environments/environment';
import { ApiResponse } from '../../core/http/api-response';

export interface ComingSoonMovie {
  id?: number; // Sin valor mientras no se ha guardado
  titulo: string;
  sinopsis: string;
  poster: string;
  fechaEstreno: string;
  estudio: string;
  genero: string;
  director: string;
  trailer: string;
  duracion: string;
  actores: string[];
}

/** Próximos estrenos. Sin datos de respaldo: si la API falla es mejor no anunciar nada */
@Injectable({ providedIn: 'root' })
export class ComingSoonApi {
  private http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/coming-soon`;

  getAll(): Observable<ComingSoonMovie[]> {
    return this.http.get<ApiResponse<ComingSoonMovie[]>>(this.url).pipe(
      map(({ data }) => data.map(withCast)),
      catchError((error) => {
        console.error('Error al obtener próximos estrenos:', error);
        return of([]);
      })
    );
  }

  getById(id: number): Observable<ComingSoonMovie | null> {
    return this.http.get<ApiResponse<ComingSoonMovie>>(`${this.url}/${id}`).pipe(
      map(({ data }) => withCast(data)),
      catchError((error) => {
        console.error('Error al obtener próximo estreno:', error);
        return of(null);
      })
    );
  }

  create(movie: Partial<ComingSoonMovie>): Observable<boolean> {
    return this.succeeds(this.http.post(this.url, toPayload(movie)), 'Error al crear próximo estreno:');
  }

  update(id: number, movie: Partial<ComingSoonMovie>): Observable<boolean> {
    return this.succeeds(this.http.put(`${this.url}/${id}`, toPayload(movie)), 'Error al actualizar próximo estreno:');
  }

  delete(id: number): Observable<boolean> {
    return this.succeeds(this.http.delete(`${this.url}/${id}`), 'Error al eliminar próximo estreno:');
  }

  validate(movie: Partial<ComingSoonMovie>): { valid: boolean; errors: string[] } {
    const errors: string[] = [];

    if (!movie.titulo?.trim()) errors.push('El título es requerido');
    if (!movie.director?.trim()) errors.push('El director es requerido');
    if (!movie.sinopsis?.trim()) errors.push('La sinopsis es requerida');
    if (!movie.genero?.trim()) errors.push('El género es requerido');
    if (!movie.poster?.trim()) errors.push('La URL del poster es requerida');
    if (!movie.fechaEstreno?.trim()) errors.push('La fecha de estreno es requerida');

    if (movie.fechaEstreno) {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      if (new Date(movie.fechaEstreno) < today) errors.push('La fecha de estreno debe ser futura');
    }
    // El tráiler es el identificador del vídeo en YouTube
    if (movie.trailer && !/^[a-zA-Z0-9_-]{11}$/.test(movie.trailer)) {
      errors.push('El trailer debe ser un ID válido de YouTube (11 caracteres)');
    }

    return { valid: errors.length === 0, errors };
  }

  private succeeds(request: Observable<unknown>, message: string): Observable<boolean> {
    return request.pipe(
      map(() => true),
      catchError((error) => {
        console.error(message, error);
        return of(false);
      })
    );
  }
}

const withCast = (movie: ComingSoonMovie): ComingSoonMovie => ({ ...movie, actores: movie.actores || [] });

/** Solo los campos que la API admite al guardar */
const toPayload = (movie: Partial<ComingSoonMovie>): Partial<ComingSoonMovie> => {
  const { titulo, sinopsis, poster, fechaEstreno, estudio, genero, director, trailer, duracion, actores } = movie;
  return {
    titulo,
    sinopsis,
    poster,
    fechaEstreno,
    estudio,
    genero,
    director,
    trailer,
    duracion,
    actores: actores || []
  };
};
