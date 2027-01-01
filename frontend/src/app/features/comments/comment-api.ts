import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';

import { environment } from '../../../environments/environment';
import { ApiResponse } from '../../core/http/api-response';

export type CommentKind = 'pelicula' | 'sistema' | 'sugerencia';
export type ModerationState = 'activo' | 'oculto';
export type Reaction = 'like' | 'dislike';

export interface Comment {
  id: number;
  usuarioId: number;
  tipo: CommentKind;
  peliculaId?: number;
  titulo: string;
  contenido: string;
  puntuacion?: number;
  estado: 'activo' | 'oculto' | 'moderacion' | 'rechazado';
  esDestacado: boolean;
  fechaCreacion: string;
  fechaActualizacion: string;
  usuarioNombre?: string;
  usuarioAvatar?: string;
  peliculaTitulo?: string;
  peliculaPoster?: string;
  totalLikes?: number;
  totalDislikes?: number;
  totalReplies?: number;
  userReaction?: Reaction | null;
}

export interface CommentReply {
  id: number;
  comentarioId: number;
  usuarioId: number;
  contenido: string;
  fechaCreacion: string;
  usuarioNombre: string;
  usuarioAvatar?: string;
}

export interface CommentStats {
  totalComentarios: number;
  puntuacionPromedio: number;
  distribucionPuntuaciones: {
    estrellas5: number;
    estrellas4: number;
    estrellas3: number;
    estrellas2: number;
    estrellas1: number;
  };
}

export interface CommentData {
  titulo: string;
  contenido: string;
  puntuacion?: number;
}

export interface NewComment extends CommentData {
  tipo: CommentKind;
  peliculaId?: number;
}

export interface ReactionResult {
  action: 'created' | 'updated' | 'removed';
  stats: { totalLikes: number; totalDislikes: number };
}

@Injectable({ providedIn: 'root' })
export class CommentApi {
  private http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/comments`;

  getByMovie(movieId: number, page = 1, limit = 20) {
    return this.page<{ comentarios: Comment[]; estadisticas: CommentStats }>(
      `movie/${movieId}/with-reactions`,
      page,
      limit
    );
  }

  getSuggestions(page = 1, limit = 10) {
    return this.page<Comment[]>('suggestions-with-reactions', page, limit);
  }

  getMine(page = 1, limit = 20) {
    return this.page<Comment[]>('user/my-comments-with-reactions', page, limit);
  }

  create(comment: NewComment): Observable<unknown> {
    return this.http.post(this.url, comment);
  }

  update(id: number, changes: CommentData): Observable<unknown> {
    return this.http.put(`${this.url}/${id}`, changes);
  }

  delete(id: number): Observable<unknown> {
    return this.http.delete(`${this.url}/${id}`);
  }

  react(id: number, tipo: Reaction): Observable<ReactionResult> {
    return this.http
      .post<ApiResponse<ReactionResult>>(`${this.url}/${id}/reactions`, { tipo })
      .pipe(map(({ data }) => data));
  }

  getReplies(commentId: number, page = 1, limit = 10): Observable<CommentReply[]> {
    return this.page<CommentReply[]>(`${commentId}/replies`, page, limit).pipe(map(({ data }) => data));
  }

  createReply(commentId: number, contenido: string): Observable<CommentReply> {
    return this.http
      .post<ApiResponse<CommentReply>>(`${this.url}/${commentId}/replies`, { contenido })
      .pipe(map(({ data }) => data));
  }

  deleteReply(replyId: number): Observable<unknown> {
    return this.http.delete(`${this.url}/replies/${replyId}`);
  }

  /** Lo publicado o lo oculto; solo para administradores */
  getForAdmin(estado: ModerationState, page: number, limit: number) {
    return this.http.get<ApiResponse<Comment[]>>(`${this.url}/admin`, { params: { estado, page, limit } });
  }

  setState(id: number, estado: ModerationState): Observable<unknown> {
    return this.http.patch(`${this.url}/${id}/status`, { estado });
  }

  private page<T>(path: string, page: number, limit: number): Observable<ApiResponse<T>> {
    return this.http.get<ApiResponse<T>>(`${this.url}/${path}`, { params: { page, limit } });
  }
}
