import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { AuthSession } from '../../../../core/auth/auth-session';
import { Avatar } from '../../../../shared/avatar/avatar';
import { formatDateTime } from '../../../../shared/dates';
import { Toaster } from '../../../../shared/toast/toaster';
import { Comment, CommentApi, Reaction } from '../../../comments/comment-api';

const PAGE_SIZE = 5;

const STATUS_TEXT: Record<Comment['estado'], string> = {
  activo: 'Publicado',
  moderacion: 'En Moderación',
  rechazado: 'Rechazado',
  oculto: 'Oculto'
};

/** El comentario como queda al pulsar una reacción, antes de que responda el servidor */
function withReaction(comment: Comment, reaction: Reaction): Comment {
  const previous = comment.userReaction;
  const next = previous === reaction ? null : reaction;
  const count = (kind: Reaction, total = 0) => total - (previous === kind ? 1 : 0) + (next === kind ? 1 : 0);
  return {
    ...comment,
    userReaction: next,
    totalLikes: count('like', comment.totalLikes),
    totalDislikes: count('dislike', comment.totalDislikes)
  };
}

/** Reseñas y sugerencias de quien tiene la sesión */
@Component({
  selector: 'app-my-comments',
  templateUrl: './my-comments.html',
  styleUrls: ['../panel.css', './my-comments.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Avatar]
})
export class MyComments {
  private commentApi = inject(CommentApi);
  private toaster = inject(Toaster);
  protected readonly auth = inject(AuthSession);

  protected readonly comments = signal<Comment[]>([]);
  protected readonly loading = signal(false);
  protected readonly page = signal(1);
  protected readonly totalPages = signal(1);
  protected readonly pages = computed(() => Array.from({ length: this.totalPages() }, (_, i) => i + 1));

  protected readonly statusText = STATUS_TEXT;
  protected readonly formatDate = formatDateTime;

  constructor() {
    this.load();
  }

  protected refresh(): void {
    this.page.set(1);
    this.load();
  }

  protected goTo(page: number): void {
    this.page.set(page);
    this.load();
  }

  protected react(comment: Comment, reaction: Reaction): void {
    if (!this.auth.isLoggedIn()) {
      this.toaster.showWarning('Debes iniciar sesión para reaccionar');
      return;
    }

    this.patch(comment.id, withReaction(comment, reaction));
    this.commentApi.react(comment.id, reaction).subscribe({
      next: ({ action, stats }) => {
        this.patch(comment.id, stats);
        this.toaster.showSuccess(
          action === 'removed' ? 'Reacción eliminada' : `¡${reaction === 'like' ? 'Me gusta' : 'No me gusta'}!`
        );
      },
      error: (error) => {
        console.error('Error al reaccionar:', error);
        this.patch(comment.id, comment);
        this.toaster.showError('Error al procesar reacción');
      }
    });
  }

  private load(): void {
    this.loading.set(true);
    this.commentApi.getMine(this.page(), PAGE_SIZE).subscribe({
      next: ({ data, pagination }) => {
        this.comments.set(data);
        this.totalPages.set(pagination?.totalPages || 1);
        this.loading.set(false);
      },
      error: (error) => {
        console.error('Error cargando comentarios del usuario:', error);
        this.comments.set([]);
        this.loading.set(false);
        this.toaster.showError('Error al cargar comentarios');
      }
    });
  }

  private patch(id: number, changes: Partial<Comment>): void {
    this.comments.update((comments) => comments.map((c) => (c.id === id ? { ...c, ...changes } : c)));
  }
}
