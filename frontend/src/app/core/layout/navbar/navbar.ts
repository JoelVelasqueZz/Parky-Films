import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router';

import { CartStore } from '../../../features/booking/cart-store';
import { HoldStore } from '../../../features/booking/hold-store';
import { TicketStore, shortDay } from '../../../features/booking/ticket-store';
import { Movie, MovieApi } from '../../../features/movies/movie-api';
import { PointsApi } from '../../../features/rewards/points-api';
import { Avatar } from '../../../shared/avatar/avatar';
import { Hop } from '../../../shared/motion';
import { AuthSession } from '../../auth/auth-session';

@Component({
  selector: 'app-navbar',
  templateUrl: './navbar.html',
  styleUrl: './navbar.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, RouterLinkActive, FormsModule, Hop, Avatar]
})
export class Navbar {
  private router = inject(Router);
  private movieApi = inject(MovieApi);
  protected readonly auth = inject(AuthSession);
  private cart = inject(CartStore);
  private holds = inject(HoldStore);

  /** Productos del bar y asientos apartados */
  protected readonly cartCount = computed(() => this.cart.count() + (this.holds.hold()?.asientos.length ?? 0));

  /** La función más cercana para la que hay entradas */
  protected readonly ticket = inject(TicketStore).next;
  protected readonly shortDay = shortDay;

  protected readonly points = inject(PointsApi).points;
  protected readonly pointsLabel = computed(() => {
    const points = this.points();
    return points >= 1000 ? `${(points / 1000).toFixed(1)}k` : `${points}`;
  });
  protected readonly pointsTooltip = computed(() => {
    const points = this.points();
    if (points === 0) return 'No tienes puntos. ¡Compra entradas para ganar puntos!';
    // 100 puntos = $1
    return `Tienes ${points} puntos (equivalente a $${(points / 100).toFixed(2)})`;
  });

  protected readonly suggestions = signal<Movie[]>([]);
  protected readonly suggestionsOpen = signal(false);

  /** El menú del teléfono; se cierra al llegar a otra página */
  protected readonly menuOpen = signal(false);

  constructor() {
    this.router.events.pipe(takeUntilDestroyed()).subscribe((event) => {
      if (event instanceof NavigationEnd) this.menuOpen.set(false);
    });
  }

  protected suggest(event: Event): void {
    const term = (event.target as HTMLInputElement).value.trim();
    if (!term) {
      this.suggestions.set([]);
      this.closeSuggestions();
      return;
    }
    if (term.length < 2) return;

    this.movieApi.search(term).subscribe({
      next: (movies) => {
        this.suggestions.set(movies.slice(0, 5));
        this.suggestionsOpen.set(movies.length > 0);
      },
      error: (error) => {
        console.error('Error en sugerencias:', error);
        this.suggestions.set([]);
        this.closeSuggestions();
      }
    });
  }

  protected openSuggestions(): void {
    this.suggestionsOpen.set(true);
  }

  protected closeSuggestions(): void {
    this.suggestionsOpen.set(false);
  }

  protected openMovie(movie: Movie): void {
    this.closeSuggestions();
    this.router.navigate(['/movie', movie.id]);
  }

  protected search(term: string): void {
    if (!term.trim()) return;
    this.closeSuggestions();
    this.router.navigate(['/buscar', term.trim()]);
  }

  /** En la página de recompensas, el chip de puntos lleva al perfil */
  protected openPoints(): void {
    this.router.navigate([this.router.url === '/rewards' ? '/profile' : '/rewards']);
  }

  protected async logout(): Promise<void> {
    if (!(await this.holds.confirmLeaving('cerrar sesión'))) return;
    this.auth.logout();
    this.router.navigate(['/home']);
  }
}
