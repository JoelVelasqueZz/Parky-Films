import { ChangeDetectionStrategy, Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';

import { AuthSession } from '../../../core/auth/auth-session';
import { errorMessage } from '../../../core/http/api-error';
import { Toaster } from '../../../shared/toast/toaster';
import { CommentItem } from '../comment-item/comment-item';
import { Comment, CommentApi, CommentStats } from '../comment-api';
import { RatingSummary } from '../rating-summary/rating-summary';

const PAGE_SIZE = 10;
const MIN_TITLE_LENGTH = 3;
const MIN_CONTENT_LENGTH = 10;

/** Reseñas de una película o sugerencias: la lista y el formulario para escribir */
@Component({
  selector: 'app-comments',
  templateUrl: './comments.html',
  styleUrls: ['../comments-shared.css', './comments.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, RouterLink, CommentItem, RatingSummary]
})
export class Comments implements OnInit {
  private commentApi = inject(CommentApi);
  private toaster = inject(Toaster);
  protected readonly auth = inject(AuthSession);

  readonly kind = input<'pelicula' | 'sugerencia'>('pelicula');
  readonly movieId = input<number>();

  protected readonly comments = signal<Comment[]>([]);
  protected readonly stats = signal<CommentStats | undefined>(undefined);
  protected readonly loading = signal(false);
  protected readonly editingId = signal<number | null>(null);

  protected readonly page = signal(1);
  protected readonly totalPages = signal(1);
  protected readonly pages = computed(() => Array.from({ length: this.totalPages() }, (_, i) => i + 1));

  protected readonly formOpen = signal(false);
  protected readonly submitting = signal(false);
  protected readonly title = signal('');
  protected readonly content = signal('');
  protected readonly rating = signal(5);

  ngOnInit(): void {
    this.load();
  }

  protected load(): void {
    const movieId = this.movieId();
    if (this.kind() === 'sugerencia') {
      this.loading.set(true);
      this.commentApi.getSuggestions(this.page(), PAGE_SIZE).subscribe({
        next: ({ data, pagination }) => this.show(data, pagination?.totalPages),
        error: (error) => this.loadFailed(error)
      });
    } else if (movieId) {
      this.loading.set(true);
      this.commentApi.getByMovie(movieId, this.page(), PAGE_SIZE).subscribe({
        next: ({ data, pagination }) => {
          this.stats.set(data.estadisticas);
          this.show(data.comentarios, pagination?.totalPages);
        },
        error: (error) => this.loadFailed(error)
      });
    }
  }

  protected goTo(page: number): void {
    this.page.set(page);
    this.load();
  }

  protected toggleForm(): void {
    this.formOpen.update((open) => !open);
    if (!this.formOpen()) this.resetForm();
  }

  protected publish(): void {
    const problem = this.problem();
    if (problem) {
      this.toaster.showWarning(problem);
      return;
    }

    this.submitting.set(true);
    this.commentApi
      .create({
        tipo: this.kind(),
        peliculaId: this.movieId(),
        titulo: this.title(),
        contenido: this.content(),
        puntuacion: this.rating()
      })
      .subscribe({
        next: () => {
          this.toaster.showSuccess('Comentario creado exitosamente');
          this.resetForm();
          this.formOpen.set(false);
          this.submitting.set(false);
          this.load();
        },
        error: (error) => {
          console.error('Error creating comment:', error);
          this.toaster.showError(errorMessage(error, 'Error al crear comentario'));
          this.submitting.set(false);
        }
      });
  }

  /** Lo que impide publicar, si algo lo impide */
  private problem(): string | null {
    const title = this.title();
    const content = this.content();
    if (!title.trim()) return 'El título es requerido';
    if (title.length < MIN_TITLE_LENGTH) return `El título debe tener al menos ${MIN_TITLE_LENGTH} caracteres`;
    if (!content.trim()) return 'El contenido es requerido';
    if (content.length < MIN_CONTENT_LENGTH) {
      return `El contenido debe tener al menos ${MIN_CONTENT_LENGTH} caracteres`;
    }
    return null;
  }

  private resetForm(): void {
    this.title.set('');
    this.content.set('');
    this.rating.set(5);
  }

  private show(comments: Comment[], totalPages = 1): void {
    this.comments.set(comments);
    this.totalPages.set(totalPages);
    this.loading.set(false);
  }

  private loadFailed(error: unknown): void {
    console.error('Error cargando comentarios:', error);
    this.loading.set(false);
  }
}
