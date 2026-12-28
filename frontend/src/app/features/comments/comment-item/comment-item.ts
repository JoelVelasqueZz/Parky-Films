import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  output,
  signal
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';

import { AuthSession } from '../../../core/auth/auth-session';
import { formatDateTime } from '../../../shared/dates';
import { Toaster } from '../../../shared/toast/toaster';
import { Comment, CommentApi, CommentReply, Reaction } from '../comment-api';

const MIN_REPLY_LENGTH = 3;

/** Un comentario con sus reacciones, sus respuestas y, si es propio, su edición */
@Component({
  selector: 'app-comment-item',
  templateUrl: './comment-item.html',
  styleUrls: ['../comments-shared.css', './comment-item.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, RouterLink]
})
export class CommentItem {
  private commentApi = inject(CommentApi);
  private toaster = inject(Toaster);
  protected readonly auth = inject(AuthSession);

  readonly comment = input.required<Comment>();
  readonly showMovie = input(false);
  /** Lo decide la lista: solo un comentario se edita a la vez */
  readonly editing = input(false);

  readonly editStart = output<void>();
  readonly editEnd = output<void>();
  /** El comentario cambió en el servidor: hay que recargar la lista */
  readonly changed = output<void>();

  /** Copia local para reflejar reacciones y respuestas sin recargar */
  protected readonly data = linkedSignal(() => this.comment());
  protected readonly mine = computed(() => this.auth.user()?.id === this.data().usuarioId);

  protected readonly reacting = signal(false);

  protected readonly replies = signal<CommentReply[] | null>(null);
  protected readonly repliesOpen = signal(false);
  protected readonly loadingReplies = signal(false);
  protected readonly replyOpen = signal(false);
  protected readonly replyText = signal('');
  protected readonly sendingReply = signal(false);

  protected readonly editTitle = signal('');
  protected readonly editContent = signal('');
  protected readonly editRating = signal<number | undefined>(undefined);
  protected readonly saving = signal(false);

  protected readonly formatDate = formatDateTime;

  protected isActive(reaction: Reaction): boolean {
    return this.data().userReaction === reaction && !this.reacting();
  }

  protected react(reaction: Reaction): void {
    if (!this.auth.isLoggedIn()) {
      this.toaster.showWarning('Debes iniciar sesión para reaccionar');
      return;
    }
    if (this.reacting()) return;

    this.reacting.set(true);
    this.commentApi.react(this.data().id, reaction).subscribe({
      next: ({ action, stats }) => {
        const userReaction = action === 'removed' ? null : reaction;
        this.data.update((comment) => ({ ...comment, ...stats, userReaction }));
        this.reacting.set(false);

        const name = reaction === 'like' ? 'Me gusta' : 'No me gusta';
        if (action === 'removed') this.toaster.showInfo('Reacción eliminada');
        else if (action === 'created') this.toaster.showSuccess(`¡${name}!`);
        else this.toaster.showInfo(`Cambiado a ${name.toLowerCase()}`);
      },
      error: (error) => {
        console.error('Error al reaccionar:', error);
        this.toaster.showError('Error al procesar reacción');
        this.reacting.set(false);
      }
    });
  }

  protected toggleReplies(): void {
    if (!this.repliesOpen() && !this.replies()) this.loadReplies();
    this.repliesOpen.update((open) => !open);
  }

  protected toggleReplyForm(): void {
    if (!this.auth.user()) {
      this.toaster.showWarning('Debes iniciar sesión para responder');
      return;
    }
    this.replyOpen.update((open) => !open);
    this.replyText.set('');
  }

  protected sendReply(): void {
    const text = this.replyText();
    if (!text.trim()) {
      this.toaster.showWarning('El contenido de la respuesta es requerido');
      return;
    }
    if (text.length < MIN_REPLY_LENGTH) {
      this.toaster.showWarning(`La respuesta debe tener al menos ${MIN_REPLY_LENGTH} caracteres`);
      return;
    }

    this.sendingReply.set(true);
    this.commentApi.createReply(this.data().id, text).subscribe({
      next: () => {
        this.toaster.showSuccess('Respuesta enviada exitosamente');
        this.countReplies(1);
        this.repliesOpen.set(true);
        this.replyOpen.set(false);
        this.sendingReply.set(false);
      },
      error: (error) => {
        console.error('Error creando respuesta:', error);
        this.toaster.showError('Error al enviar respuesta');
        this.sendingReply.set(false);
      }
    });
  }

  protected deleteReply(reply: CommentReply): void {
    if (!confirm('¿Estás seguro de que quieres eliminar esta respuesta?')) return;

    this.commentApi.deleteReply(reply.id).subscribe({
      next: () => {
        this.toaster.showSuccess('Respuesta eliminada exitosamente');
        this.countReplies(-1);
      },
      error: (error) => {
        console.error('Error eliminando respuesta:', error);
        this.toaster.showError('Error al eliminar respuesta');
      }
    });
  }

  protected startEdit(): void {
    const { titulo, contenido, puntuacion } = this.data();
    this.editTitle.set(titulo);
    this.editContent.set(contenido);
    this.editRating.set(puntuacion);
    this.editStart.emit();
  }

  protected saveEdit(): void {
    this.saving.set(true);
    const changes = { titulo: this.editTitle(), contenido: this.editContent(), puntuacion: this.editRating() };
    this.commentApi.update(this.data().id, changes).subscribe({
      next: () => {
        this.toaster.showSuccess('Comentario actualizado exitosamente');
        this.saving.set(false);
        this.editEnd.emit();
        this.changed.emit();
      },
      error: (error) => {
        console.error('Error updating comment:', error);
        this.toaster.showError('Error al actualizar comentario');
        this.saving.set(false);
      }
    });
  }

  protected remove(): void {
    if (!confirm('¿Estás seguro de que quieres eliminar este comentario? Esta acción no se puede deshacer.')) return;

    this.commentApi.delete(this.data().id).subscribe({
      next: () => {
        this.toaster.showSuccess('Comentario eliminado exitosamente');
        this.changed.emit();
      },
      error: (error) => {
        console.error('Error deleting comment:', error);
        this.toaster.showError('Error al eliminar comentario');
      }
    });
  }

  /** Ajusta el contador y vuelve a pedir las respuestas */
  private countReplies(change: number): void {
    this.data.update((comment) => ({ ...comment, totalReplies: (comment.totalReplies ?? 0) + change }));
    this.loadReplies();
  }

  private loadReplies(): void {
    this.loadingReplies.set(true);
    this.commentApi.getReplies(this.data().id).subscribe({
      next: (replies) => {
        this.replies.set(replies);
        this.loadingReplies.set(false);
      },
      error: (error) => {
        console.error('Error cargando respuestas:', error);
        this.toaster.showError('Error al cargar respuestas');
        this.loadingReplies.set(false);
      }
    });
  }
}
