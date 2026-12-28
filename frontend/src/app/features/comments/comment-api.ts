import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface Comment {
  id: number;
  usuarioId: number;
  tipo: 'pelicula' | 'sistema' | 'sugerencia';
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
  totalReplies?: number; //  CONTADOR DE RESPUESTAS
  userReaction?: 'like' | 'dislike' | null;
}

//  INTERFAZ PARA RESPUESTAS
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

export interface CreateCommentData {
  tipo: 'pelicula' | 'sistema' | 'sugerencia';
  peliculaId?: number;
  titulo: string;
  contenido: string;
  puntuacion?: number;
}

//  INTERFAZ PARA CREAR RESPUESTA
export interface CreateReplyData {
  contenido: string;
}

export interface UpdateCommentData {
  titulo?: string;
  contenido?: string;
  puntuacion?: number;
}

export interface ApiResponse<T> {
  data: T;
  pagination?: { page: number; limit: number; total: number; totalPages?: number };
}

@Injectable({
  providedIn: 'root'
})
export class CommentApi {
  private http = inject(HttpClient);

  private apiUrl = `${environment.apiUrl}/comments`;

  // ==================== MÉTODOS PÚBLICOS CON AUTENTICACIÓN ====================

  /**
   *  CREAR COMENTARIO CON TOKEN
   */
  create(commentData: CreateCommentData): Observable<ApiResponse<Comment>> {
    return this.http.post<ApiResponse<Comment>>(`${this.apiUrl}`, commentData);
  }

  /**
   *  ACTUALIZAR COMENTARIO CON TOKEN
   */
  update(id: number, updateData: UpdateCommentData): Observable<ApiResponse<Comment>> {
    return this.http.put<ApiResponse<Comment>>(`${this.apiUrl}/${id}`, updateData);
  }

  /**
   *  ELIMINAR COMENTARIO CON TOKEN
   */
  delete(id: number): Observable<ApiResponse<any>> {
    return this.http.delete<ApiResponse<any>>(`${this.apiUrl}/${id}`);
  }

  // ==================== MÉTODOS DE RESPUESTAS ====================

  /**
   *  CREAR RESPUESTA A COMENTARIO
   */
  createReply(commentId: number, replyData: CreateReplyData): Observable<ApiResponse<CommentReply>> {
    return this.http.post<ApiResponse<CommentReply>>(`${this.apiUrl}/${commentId}/replies`, replyData);
  }

  /**
   *  OBTENER RESPUESTAS DE UN COMENTARIO
   */
  getReplies(commentId: number, page = 1, limit = 10): Observable<ApiResponse<CommentReply[]>> {
    const params = new HttpParams().set('page', page.toString()).set('limit', limit.toString());
    return this.http.get<ApiResponse<CommentReply[]>>(`${this.apiUrl}/${commentId}/replies`, { params });
  }

  /**
   *  ELIMINAR RESPUESTA
   */
  deleteReply(replyId: number): Observable<ApiResponse<any>> {
    return this.http.delete<ApiResponse<any>>(`${this.apiUrl}/replies/${replyId}`);
  }

  // ==================== MÉTODOS AUXILIARES (SIN CAMBIOS) ====================

  getStarsArray(rating: number): { filled: boolean; half: boolean }[] {
    const stars = [];
    const fullStars = Math.floor(rating);
    const hasHalfStar = rating % 1 >= 0.5;

    for (let i = 1; i <= 5; i++) {
      stars.push({
        filled: i <= fullStars,
        half: i === fullStars + 1 && hasHalfStar
      });
    }

    return stars;
  }

  formatDate(dateString: string): string {
    const date = new Date(dateString);
    return date.toLocaleDateString('es-ES', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  getTypeText(tipo: string): string {
    const typeMap = {
      pelicula: 'Reseña de película',
      sistema: 'Comentario del sistema',
      sugerencia: 'Sugerencia'
    };
    return typeMap[tipo as keyof typeof typeMap] || tipo;
  }

  //  MÉTODO PARA VERIFICAR SI EL USUARIO ESTÁ AUTENTICADO
  isAuthenticated(): boolean {
    const token = localStorage.getItem('auth_token');
    const isAuth = localStorage.getItem('is_authenticated') === 'true';

    return !!(token && isAuth);
  }

  addReaction(commentId: number, tipo: 'like' | 'dislike'): Observable<ApiResponse<any>> {
    return this.http.post<ApiResponse<any>>(`${this.apiUrl}/${commentId}/reactions`, { tipo });
  }

  getByMovieWithReactions(peliculaId: number, page = 1, limit = 20): Observable<ApiResponse<any>> {
    const params = new HttpParams().set('page', page.toString()).set('limit', limit.toString());

    return this.http.get<ApiResponse<any>>(`${this.apiUrl}/movie/${peliculaId}/with-reactions`, {
      params
    });
  }

  getMyCommentsWithReactions(page = 1, limit = 20): Observable<ApiResponse<any>> {
    const params = new HttpParams().set('page', page.toString()).set('limit', limit.toString());

    return this.http.get<ApiResponse<any>>(`${this.apiUrl}/user/my-comments-with-reactions`, {
      params
    });
  }

  getSystemFeedbackWithReactions(page = 1, limit = 10): Observable<any> {
    const params = new HttpParams().set('page', page.toString()).set('limit', limit.toString());

    return this.http.get<any>(`${this.apiUrl}/suggestions-with-reactions`, {
      params
    });
  }
}
