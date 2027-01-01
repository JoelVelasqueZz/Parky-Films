import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';

import { rejectionReason } from '../../../core/http/api-error';
import { formatDateTime } from '../../../shared/dates';
import { Toaster } from '../../../shared/toast/toaster';
import { Comment, CommentApi, ModerationState } from '../../comments/comment-api';

const PAGE_SIZE = 20;

/** Lo que publican los clientes: ocultar algo no lo borra y se puede deshacer */
@Component({
  selector: 'app-admin-reviews',
  templateUrl: './admin-reviews.html',
  styleUrl: './admin-reviews.css',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AdminReviews {
  private readonly api = inject(CommentApi);
  private readonly toaster = inject(Toaster);

  protected readonly state = signal<ModerationState>('activo');
  protected readonly comments = signal<Comment[] | null>(null);
  protected readonly failed = signal(false);
  protected readonly page = signal(1);
  protected readonly totalPages = signal(1);
  protected readonly busy = signal<number | null>(null);
  protected readonly formatDate = formatDateTime;

  constructor() {
    this.load();
  }

  protected show(state: ModerationState): void {
    this.state.set(state);
    this.goTo(1);
  }

  protected goTo(page: number): void {
    this.page.set(page);
    this.load();
  }

  protected load(): void {
    const state = this.state();
    this.failed.set(false);
    this.comments.set(null);
    this.api.getForAdmin(state, this.page(), PAGE_SIZE).subscribe({
      next: ({ data, pagination }) => {
        // Si se cambió de pestaña mientras cargaba, esta respuesta ya no sirve
        if (state !== this.state()) return;
        this.totalPages.set(pagination?.totalPages || 1);
        // Al ocultar la última de una página, esa página deja de existir
        if (!data.length && this.page() > 1) return this.goTo(this.page() - 1);
        this.comments.set(data);
      },
      error: () => this.failed.set(true)
    });
  }

  protected toggle(comment: Comment): void {
    const state = this.state() === 'activo' ? 'oculto' : 'activo';
    this.busy.set(comment.id);
    this.api.setState(comment.id, state).subscribe({
      next: () => {
        this.busy.set(null);
        this.toaster.showSuccess(state === 'oculto' ? 'Ya no se ve en la web ni en la app' : 'Se vuelve a ver');
        this.load();
      },
      error: (error) => {
        this.busy.set(null);
        this.toaster.showError(rejectionReason(error, 'No se pudo cambiar'));
      }
    });
  }
}
