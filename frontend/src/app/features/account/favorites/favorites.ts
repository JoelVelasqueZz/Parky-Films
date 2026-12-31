import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { AuthSession } from '../../../core/auth/auth-session';
import { ImageFallback, PosterTransition } from '../../../shared/poster';
import { Toaster } from '../../../shared/toast/toaster';
import { FavoriteMovie, FavoritesApi } from '../favorites-api';
import { Confirmer } from '../../../shared/confirm/confirmer';

const PAGE_SIZE = 8;
const ALL = 'todos';

@Component({
  selector: 'app-favorites',
  templateUrl: './favorites.html',
  styleUrl: './favorites.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, PosterTransition, ImageFallback, DecimalPipe]
})
export class Favorites implements OnInit {
  private readonly confirmer = inject(Confirmer);
  private auth = inject(AuthSession);
  private favoritesApi = inject(FavoritesApi);
  private router = inject(Router);
  private toaster = inject(Toaster);

  protected readonly favorites = signal<FavoriteMovie[]>([]);
  protected readonly loading = signal(true);
  protected readonly genre = signal(ALL);
  protected readonly page = signal(1);
  protected readonly view = signal<'grid' | 'list'>('grid');

  protected readonly genres = computed(() => [
    ALL,
    ...new Set(
      this.favorites()
        .map((f) => f.genero)
        .sort()
    )
  ]);
  protected readonly filtered = computed(() => {
    const genre = this.genre();
    return genre === ALL ? this.favorites() : this.favorites().filter((f) => f.genero === genre);
  });
  protected readonly visible = computed(() => {
    const start = (this.page() - 1) * PAGE_SIZE;
    return this.filtered().slice(start, start + PAGE_SIZE);
  });
  protected readonly pages = computed(() =>
    Array.from({ length: Math.ceil(this.filtered().length / PAGE_SIZE) }, (_, i) => i + 1)
  );

  ngOnInit(): void {
    this.favoritesApi.getMine().subscribe((favorites) => {
      this.favorites.set(favorites);
      this.loading.set(false);
    });
  }

  protected filterBy(genre: string): void {
    this.genre.set(genre);
    this.page.set(1);
  }

  protected goTo(page: number): void {
    if (page >= 1 && page <= this.pages().length) this.page.set(page);
  }

  protected open(movieId: number): void {
    this.router.navigate(['/movie', movieId]);
  }

  protected remove(movieId: number): void {
    const user = this.auth.user();
    if (!user) return;

    this.favoritesApi.remove(user.id, movieId).subscribe((removed) => {
      if (!removed) {
        this.toaster.showError('Error al remover de favoritas');
        return;
      }
      this.favorites.update((favorites) => favorites.filter((f) => f.peliculaId !== movieId));
      this.toaster.showSuccess('Película removida de favoritas');
      if (this.visible().length === 0 && this.page() > 1) this.page.update((page) => page - 1);
    });
  }

  protected async removeAll(): Promise<void> {
    if (!(await this.confirmer.confirm('¿Quitar todas tus favoritas?', 'Quitar todas'))) return;

    this.favoritesApi.clear().subscribe((cleared) => {
      if (cleared) {
        this.favorites.set([]);
        this.toaster.showSuccess('Todas las favoritas han sido eliminadas');
      } else {
        this.toaster.showError('Error al eliminar todas las favoritas');
      }
    });
  }

  protected addedAgo(date: string): string {
    const days = Math.floor((Date.now() - new Date(date).getTime()) / (1000 * 60 * 60 * 24));

    if (days === 0) return 'Hoy';
    if (days === 1) return 'Ayer';
    if (days < 7) return `Hace ${days} días`;
    if (days < 30) return days < 14 ? 'Hace 1 semana' : `Hace ${Math.floor(days / 7)} semanas`;
    return days < 60 ? 'Hace 1 mes' : `Hace ${Math.floor(days / 30)} meses`;
  }
}
