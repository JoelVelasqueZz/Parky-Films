import { Injectable } from '@angular/core';
import { HttpClient,HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface Comment {
  id: number;
  usuario_id: number;
  tipo: 'pelicula' | 'sistema' | 'sugerencia';
  pelicula_id?: number;
  titulo: string;
  contenido: string;
  puntuacion?: number;
  estado: 'activo' | 'oculto' | 'moderacion' | 'rechazado';
  es_destacado: boolean;
  fecha_creacion: string;
  fecha_actualizacion: string;
  usuario_nombre?: string;
  usuario_avatar?: string;
  pelicula_titulo?: string;
  pelicula_poster?: string;
  total_likes?: number;
  total_dislikes?: number;
  total_replies?: number; //  CONTADOR DE RESPUESTAS
  user_reaction?: 'like' | 'dislike' | null;
}

//  INTERFAZ PARA RESPUESTAS
export interface CommentReply {
  id: number;
  comentario_id: number;
  usuario_id: number;
  contenido: string;
  fecha_creacion: string;
  usuario_nombre: string;
  usuario_avatar?: string;
}

export interface CommentStats {
  total_comentarios: number;
  puntuacion_promedio: number;
  distribucion_puntuaciones: {
    '5_estrellas': number;
    '4_estrellas': number;
    '3_estrellas': number;
    '2_estrellas': number;
    '1_estrella': number;
  };
}

export interface CreateCommentData {
  tipo: 'pelicula' | 'sistema' | 'sugerencia';
  pelicula_id?: number;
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
  success: boolean;
  message?: string;
  data?: T;
  errors?: any[];
}

@Injectable({
  providedIn: 'root'
})
export class CommentService {
  private apiUrl = `${environment.apiUrl}/comments`;

  constructor(private http: HttpClient) {}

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

    return this.http.post<ApiResponse<CommentReply>>(
      `${this.apiUrl}/${commentId}/replies`, 
      replyData
    );
  }

  /**
   *  OBTENER RESPUESTAS DE UN COMENTARIO
   */
  getReplies(commentId: number, page: number = 1, limit: number = 10): Observable<ApiResponse<{
    respuestas: CommentReply[];
    pagination: any;
  }>> {
    let params = new HttpParams()
      .set('page', page.toString())
      .set('limit', limit.toString());

    // Público, no necesita token
    return this.http.get<ApiResponse<any>>(`${this.apiUrl}/${commentId}/replies`, { params });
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
      'pelicula': 'Reseña de película',
      'sistema': 'Comentario del sistema',
      'sugerencia': 'Sugerencia'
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

  getByMovieWithReactions(peliculaId: number, page: number = 1, limit: number = 20): Observable<ApiResponse<any>> {
    let params = new HttpParams()
      .set('page', page.toString())
      .set('limit', limit.toString());

    return this.http.get<ApiResponse<any>>(`${this.apiUrl}/movie/${peliculaId}/with-reactions`, { 
      params 
    });
  }

  getMyCommentsWithReactions(page: number = 1, limit: number = 20): Observable<ApiResponse<any>> {
    
    let params = new HttpParams()
      .set('page', page.toString())
      .set('limit', limit.toString());

    return this.http.get<ApiResponse<any>>(`${this.apiUrl}/user/my-comments-with-reactions`, { 
      params 
    });
  }

  getSystemFeedbackWithReactions(page: number = 1, limit: number = 10): Observable<any> {
    const params = new HttpParams()
      .set('page', page.toString())
      .set('limit', limit.toString());

    return this.http.get<any>(`${this.apiUrl}/suggestions-with-reactions`, { 
      params 
    });
  }

}