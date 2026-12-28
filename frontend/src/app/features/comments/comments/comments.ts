import { Component, Input, OnInit, ChangeDetectionStrategy, inject, input } from '@angular/core';
import { CommentApi, Comment, CommentStats, CreateCommentData, CommentReply, CreateReplyData } from '../comment-api';
import { AuthSession } from '../../../core/auth/auth-session';
import { Toaster } from '../../../shared/toast/toaster';
import { RevealOnView } from '../../../shared/motion';
import { ReactiveFormsModule, FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { errorMessage } from '../../../core/http/api-error';

@Component({
  selector: 'app-comments',
  templateUrl: './comments.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrls: ['./comments.css'],
  imports: [RevealOnView, ReactiveFormsModule, FormsModule, RouterLink]
})
export class Comments implements OnInit {
  private commentService = inject(CommentApi);
  private authService = inject(AuthSession);
  private toastService = inject(Toaster);

  readonly peliculaId = input<number>();
  @Input() tipo: 'pelicula' | 'sistema' | 'sugerencia' = 'pelicula';
  @Input() showCreateForm = true;

  // Estado del componente
  comentarios: Comment[] = [];
  estadisticas?: CommentStats;
  loading = false;
  submitting = false;

  // Formulario de nuevo comentario
  showForm = false;
  nuevoComentario: CreateCommentData = {
    tipo: 'pelicula',
    titulo: '',
    contenido: '',
    puntuacion: 5
  };

  // Edición
  editingComment: Comment | null = null;
  editForm: any = {};

  //  ESTADO PARA RESPUESTAS
  repliesVisible: Record<number, boolean> = {};
  repliesData: Record<number, CommentReply[]> = {};
  loadingReplies: Record<number, boolean> = {};
  showReplyForm: Record<number, boolean> = {};
  replyForm: Record<number, CreateReplyData> = {};
  submittingReply: Record<number, boolean> = {};

  //  ESTADO PARA TRACKING DE REACCIONES
  reactionStates: Record<number, { isLiking: boolean; isDisliking: boolean }> = {};

  // Paginación
  currentPage = 1;
  totalPages = 1;
  limit = 10;

  // Usuario actual
  // Se lee al vuelo: al recargar la página la sesión se restaura después de crear este componente
  get currentUser(): any {
    return this.authService.getCurrentUser();
  }

  ngOnInit() {
    this.nuevoComentario.tipo = this.tipo;
    this.nuevoComentario.peliculaId = this.peliculaId();

    this.loadComments();
  }

  // ==================== CARGAR DATOS ====================

  loadComments(): void {
    if (this.tipo === 'sugerencia' || this.tipo === 'sistema') {
      this.loadSystemFeedbackWithReactions();
      return;
    }

    const peliculaId = this.peliculaId();
    if (!peliculaId) return;

    this.loading = true;
    this.commentService.getByMovieWithReactions(peliculaId!, this.currentPage, this.limit).subscribe({
      next: (response: any) => {
        this.comentarios = response.data.comentarios;
        this.estadisticas = response.data.estadisticas;
        this.totalPages = response.pagination?.totalPages || 1;
        this.loading = false;
      },
      error: (error: any) => {
        console.error('Error cargando comentarios:', error);
        this.loading = false;
      }
    });
  }
  loadSystemFeedbackWithReactions(): void {
    this.loading = true;
    this.commentService.getSystemFeedbackWithReactions(this.currentPage, this.limit).subscribe({
      next: (response: any) => {
        this.comentarios = response.data;
        this.totalPages = response.pagination?.totalPages || 1;
        this.loading = false;
      },
      error: (error: any) => {
        console.error('Error cargando feedback:', error);
        this.loading = false;
      }
    });
  }

  // ==================== MÉTODOS DE REACCIONES ====================

  toggleReaction(commentId: number, tipo: 'like' | 'dislike'): void {
    if (!this.isAuthenticated()) {
      this.toastService.showWarning('Debes iniciar sesión para reaccionar');
      return;
    }

    //  PREVENIR MÚLTIPLES CLICS
    if (this.reactionStates[commentId]?.isLiking || this.reactionStates[commentId]?.isDisliking) {
      return;
    }

    const comment = this.comentarios.find((c) => c.id === commentId);
    if (!comment) return;

    //  INICIALIZAR ESTADO DE REACCIÓN
    if (!this.reactionStates[commentId]) {
      this.reactionStates[commentId] = { isLiking: false, isDisliking: false };
    }

    //  MARCAR COMO EN PROGRESO
    if (tipo === 'like') {
      this.reactionStates[commentId].isLiking = true;
    } else {
      this.reactionStates[commentId].isDisliking = true;
    }

    //  ENVIAR AL SERVIDOR (SIN ACTUALIZACIÓN OPTIMISTA)
    this.commentService.addReaction(commentId, tipo).subscribe({
      next: (response) => {
        //  ACTUALIZAR CON DATOS REALES DEL SERVIDOR
        comment.totalLikes = response.data.stats.totalLikes;
        comment.totalDislikes = response.data.stats.totalDislikes;

        //  DETERMINAR REACCIÓN
        if (response.data.action === 'removed') {
          comment.userReaction = null;
          this.toastService.showInfo('Reacción eliminada');
        } else if (response.data.action === 'created') {
          comment.userReaction = tipo;
          this.toastService.showSuccess(`¡${tipo === 'like' ? 'Me gusta' : 'No me gusta'}!`);
        } else if (response.data.action === 'updated') {
          comment.userReaction = tipo;
          this.toastService.showInfo(`Cambiado a ${tipo === 'like' ? 'me gusta' : 'no me gusta'}`);
        }
        this.resetReactionState(commentId, tipo);
      },
      error: (error) => {
        console.error('Error al reaccionar:', error);
        this.toastService.showError('Error al procesar reacción');
        this.resetReactionState(commentId, tipo);
      }
    });
  }

  //  MÉTODO PARA RESETEAR ESTADO DE REACCIÓN
  private resetReactionState(commentId: number, tipo: 'like' | 'dislike'): void {
    if (this.reactionStates[commentId]) {
      if (tipo === 'like') {
        this.reactionStates[commentId].isLiking = false;
      } else {
        this.reactionStates[commentId].isDisliking = false;
      }
    }
  }
  isReactionActive(comment: Comment, tipo: 'like' | 'dislike'): boolean {
    return comment.userReaction === tipo && !this.isReactionProcessing(comment.id);
  }

  //  MÉTODO PARA VERIFICAR SI UNA REACCIÓN ESTÁ EN PROGRESO
  isReactionProcessing(commentId: number): boolean {
    return this.reactionStates[commentId]?.isLiking || this.reactionStates[commentId]?.isDisliking || false;
  }

  // ==================== MÉTODOS DE RESPUESTAS ====================

  /**
   *  Alternar visibilidad de respuestas
   */
  toggleReplies(commentId: number): void {
    if (!this.repliesVisible[commentId]) {
      // Si no están visibles, cargarlas
      this.loadReplies(commentId);
    }

    this.repliesVisible[commentId] = !this.repliesVisible[commentId];
  }

  /**
   *  Cargar respuestas de un comentario
   */
  loadReplies(commentId: number): void {
    if (this.repliesData[commentId]) {
      // Ya están cargadas
      return;
    }

    this.loadingReplies[commentId] = true;

    this.commentService.getReplies(commentId, 1, 10).subscribe({
      next: (response) => {
        this.repliesData[commentId] = response.data;
        this.loadingReplies[commentId] = false;
      },
      error: (error) => {
        console.error('Error cargando respuestas:', error);
        this.toastService.showError('Error al cargar respuestas');
        this.loadingReplies[commentId] = false;
      }
    });
  }

  /**
   *  Mostrar/ocultar formulario de respuesta
   */
  toggleReplyForm(commentId: number): void {
    if (!this.currentUser) {
      this.toastService.showWarning('Debes iniciar sesión para responder');
      return;
    }

    this.showReplyForm[commentId] = !this.showReplyForm[commentId];

    if (this.showReplyForm[commentId]) {
      // Inicializar formulario
      this.replyForm[commentId] = {
        contenido: ''
      };
    } else {
      // Limpiar formulario
      delete this.replyForm[commentId];
    }
  }

  /**
   *  Crear respuesta a comentario
   */
  createReply(commentId: number): void {
    if (!this.currentUser) {
      this.toastService.showWarning('Debes iniciar sesión para responder');
      return;
    }

    const replyData = this.replyForm[commentId];
    if (!replyData || !replyData.contenido.trim()) {
      this.toastService.showWarning('El contenido de la respuesta es requerido');
      return;
    }

    if (replyData.contenido.length < 3) {
      this.toastService.showWarning('La respuesta debe tener al menos 3 caracteres');
      return;
    }

    this.submittingReply[commentId] = true;

    this.commentService.createReply(commentId, replyData).subscribe({
      next: (response) => {
        this.toastService.showSuccess('Respuesta enviada exitosamente');

        // Actualizar contador de respuestas
        const comment = this.comentarios.find((c) => c.id === commentId);
        if (comment) {
          comment.totalReplies = (comment.totalReplies || 0) + 1;
        }

        // Recargar respuestas
        delete this.repliesData[commentId];
        this.loadReplies(commentId);
        this.repliesVisible[commentId] = true;

        // Ocultar formulario
        this.showReplyForm[commentId] = false;
        delete this.replyForm[commentId];
        this.submittingReply[commentId] = false;
      },
      error: (error) => {
        console.error('Error creando respuesta:', error);
        this.toastService.showError('Error al enviar respuesta');
        this.submittingReply[commentId] = false;
      }
    });
  }

  /**
   *  Eliminar respuesta
   */
  deleteReply(replyId: number, commentId: number): void {
    if (!confirm('¿Estás seguro de que quieres eliminar esta respuesta?')) {
      return;
    }

    this.commentService.deleteReply(replyId).subscribe({
      next: (response) => {
        this.toastService.showSuccess('Respuesta eliminada exitosamente');

        // Actualizar contador de respuestas
        const comment = this.comentarios.find((c) => c.id === commentId);
        if (comment && comment.totalReplies) {
          comment.totalReplies = comment.totalReplies - 1;
        }

        // Recargar respuestas
        delete this.repliesData[commentId];
        this.loadReplies(commentId);
      },
      error: (error) => {
        console.error('Error eliminando respuesta:', error);
        this.toastService.showError('Error al eliminar respuesta');
      }
    });
  }

  /**
   *  Verificar si el usuario puede editar una respuesta
   */
  canEditReply(reply: CommentReply): boolean {
    return this.currentUser && this.currentUser.id === reply.usuarioId;
  }

  // ==================== MÉTODOS EXISTENTES (MANTENIDOS) ====================

  createComment() {
    if (!this.currentUser) {
      this.toastService.showWarning('Debes iniciar sesión para comentar');
      return;
    }

    if (!this.validateForm()) {
      return;
    }

    this.submitting = true;

    this.commentService.create(this.nuevoComentario).subscribe({
      next: (response) => {
        this.toastService.showSuccess('Comentario creado exitosamente');
        this.resetForm();
        this.showForm = false;
        this.loadComments();
        this.submitting = false;
      },
      error: (error) => {
        console.error('Error creating comment:', error);
        this.toastService.showError(errorMessage(error, 'Error al crear comentario'));
        this.submitting = false;
      }
    });
  }

  validateForm(): boolean {
    if (!this.nuevoComentario.titulo.trim()) {
      this.toastService.showWarning('El título es requerido');
      return false;
    }

    if (this.nuevoComentario.titulo.length < 3) {
      this.toastService.showWarning('El título debe tener al menos 3 caracteres');
      return false;
    }

    if (!this.nuevoComentario.contenido.trim()) {
      this.toastService.showWarning('El contenido es requerido');
      return false;
    }

    if (this.nuevoComentario.contenido.length < 10) {
      this.toastService.showWarning('El contenido debe tener al menos 10 caracteres');
      return false;
    }

    if (
      this.tipo === 'pelicula' &&
      (!this.nuevoComentario.puntuacion || this.nuevoComentario.puntuacion < 1 || this.nuevoComentario.puntuacion > 5)
    ) {
      this.toastService.showWarning('Debes seleccionar una puntuación entre 1 y 5 estrellas');
      return false;
    }

    return true;
  }

  resetForm() {
    this.nuevoComentario = {
      tipo: this.tipo,
      peliculaId: this.peliculaId(),
      titulo: '',
      contenido: '',
      puntuacion: 5
    };
  }

  toggleForm() {
    if (!this.currentUser) {
      this.toastService.showWarning('Debes iniciar sesión para comentar');
      return;
    }
    this.showForm = !this.showForm;
    if (!this.showForm) {
      this.resetForm();
    }
  }

  startEdit(comment: Comment) {
    if (!this.canEditComment(comment)) {
      this.toastService.showWarning('No tienes permisos para editar este comentario');
      return;
    }

    this.editingComment = comment;
    this.editForm = {
      titulo: comment.titulo,
      contenido: comment.contenido,
      puntuacion: comment.puntuacion
    };
  }

  cancelEdit() {
    this.editingComment = null;
    this.editForm = {};
  }

  saveEdit() {
    if (!this.editingComment) return;

    this.submitting = true;

    this.commentService.update(this.editingComment.id, this.editForm).subscribe({
      next: (response) => {
        this.toastService.showSuccess('Comentario actualizado exitosamente');
        this.cancelEdit();
        this.loadComments();
        this.submitting = false;
      },
      error: (error) => {
        console.error('Error updating comment:', error);
        this.toastService.showError('Error al actualizar comentario');
        this.submitting = false;
      }
    });
  }

  deleteComment(comment: Comment) {
    if (!this.canEditComment(comment)) {
      this.toastService.showWarning('No tienes permisos para eliminar este comentario');
      return;
    }

    if (!confirm('¿Estás seguro de que quieres eliminar este comentario? Esta acción no se puede deshacer.')) {
      return;
    }

    this.commentService.delete(comment.id).subscribe({
      next: (response) => {
        this.toastService.showSuccess('Comentario eliminado exitosamente');
        this.loadComments();
      },
      error: (error) => {
        console.error('Error deleting comment:', error);
        this.toastService.showError('Error al eliminar comentario');
      }
    });
  }

  changePage(page: number) {
    if (page >= 1 && page <= this.totalPages) {
      this.currentPage = page;
      this.loadComments();
    }
  }

  canEditComment(comment: Comment): boolean {
    return this.currentUser && this.currentUser.id === comment.usuarioId;
  }

  isAuthenticated(): boolean {
    return this.commentService.isAuthenticated();
  }

  getStars(rating: number): { filled: boolean; half: boolean }[] {
    return this.commentService.getStarsArray(rating);
  }

  formatDate(dateString: string): string {
    return this.commentService.formatDate(dateString);
  }

  getTypeText(tipo: string): string {
    return this.commentService.getTypeText(tipo);
  }

  setRating(rating: number) {
    this.nuevoComentario.puntuacion = rating;
  }

  setEditRating(rating: number) {
    this.editForm.puntuacion = rating;
  }

  trackByCommentId(index: number, comment: Comment): number {
    return comment.id;
  }

  //  TRACK BY PARA RESPUESTAS
  trackByReplyId(index: number, reply: CommentReply): number {
    return reply.id;
  }
}
