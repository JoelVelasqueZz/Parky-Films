import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, of } from 'rxjs';
import { catchError, map } from 'rxjs/operators';

import { environment } from '../../../environments/environment';
import { ApiResponse } from '../../core/http/api-response';
import { FavoriteMovie, addLocalFavorite, isLocalFavorite, removeLocalFavorite } from './local-library';

export type { FavoriteMovie };

/** Películas favoritas. La API sabe de quién son por la sesión; `userId` solo sirve para la copia local */
@Injectable({ providedIn: 'root' })
export class FavoritesApi {
  private http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/favorites`;

  getMine(): Observable<FavoriteMovie[]> {
    return this.list(this.url);
  }

  /** Las de otra persona (solo administradores) */
  getByUser(userId: number): Observable<FavoriteMovie[]> {
    return this.list(`${this.url}/${userId}`);
  }

  add(userId: number, movie: FavoriteMovie): Observable<boolean> {
    return this.http.post(this.url, { peliculaId: movie.peliculaId }).pipe(
      map(() => true),
      catchError((error) => {
        console.error('Error al agregar a favoritas:', error);
        return of(addLocalFavorite(userId, movie));
      })
    );
  }

  remove(userId: number, movieId: number): Observable<boolean> {
    return this.http.delete(`${this.url}/${movieId}`).pipe(
      map(() => true),
      catchError((error) => {
        console.error('Error al remover de favoritas:', error);
        return of(removeLocalFavorite(userId, movieId));
      })
    );
  }

  isFavorite(userId: number, movieId: number): Observable<boolean> {
    return this.http.get<ApiResponse<{ isFavorite: boolean }>>(`${this.url}/check/${movieId}`).pipe(
      map(({ data }) => data.isFavorite),
      catchError((error) => {
        console.error('Error al verificar favorita:', error);
        return of(isLocalFavorite(userId, movieId));
      })
    );
  }

  clear(): Observable<boolean> {
    return this.http.delete(`${this.url}/clear`).pipe(
      map(() => true),
      catchError((error) => {
        console.error('Error al limpiar favoritas:', error);
        return of(false);
      })
    );
  }

  /** Si falla, una lista vacía. Una película sin calificar llega sin rating */
  private list(url: string): Observable<FavoriteMovie[]> {
    return this.http.get<ApiResponse<FavoriteMovie[]>>(url).pipe(
      map(({ data }) => data.map((favorite) => ({ ...favorite, rating: favorite.rating ?? 0 }))),
      catchError((error) => {
        console.error('Error al obtener favoritas:', error);
        return of([]);
      })
    );
  }
}
