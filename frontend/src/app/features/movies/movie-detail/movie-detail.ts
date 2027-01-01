import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';

import { AuthSession } from '../../../core/auth/auth-session';
import { PageTitle } from '../../../core/page-title';
import { ImageFallback } from '../../../shared/poster';
import { PosterTint } from '../../../shared/poster-tint';
import { Trailer } from '../../../shared/trailer/trailer';
import { HistoryApi } from '../../account/history-api';
import { Toaster } from '../../../shared/toast/toaster';
import { AdminShowtimes } from '../../admin/showtimes/admin-showtimes';
import { ShowtimeApi } from '../../booking/showtime-api';
import { Comments } from '../../comments/comments/comments';
import { Movie, MovieApi } from '../movie-api';

@Component({
  selector: 'app-movie-detail',
  templateUrl: './movie-detail.html',
  styleUrl: './movie-detail.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PosterTint, Trailer, ImageFallback, RouterLink, AdminShowtimes, Comments, DecimalPipe]
})
export class MovieDetail {
  private movieApi = inject(MovieApi);
  private showtimeApi = inject(ShowtimeApi);
  private router = inject(Router);
  private toaster = inject(Toaster);
  private historyApi = inject(HistoryApi);
  private pageTitle = inject(PageTitle);
  protected readonly auth = inject(AuthSession);

  protected readonly movieId = signal(-1);
  protected readonly movie = signal<Movie | null>(null);
  protected readonly showtimeCount = signal<number | null>(null);
  protected readonly showShowtimes = signal(false);

  protected readonly releaseDate = computed(() => {
    const value = this.movie()?.fechaEstreno;
    if (!value) return 'Por confirmar';
    const date = new Date(`${value.substring(0, 10)}T12:00:00`);
    return isNaN(date.getTime())
      ? value
      : date.toLocaleDateString('es-EC', { day: 'numeric', month: 'long', year: 'numeric' });
  });

  constructor() {
    inject(ActivatedRoute)
      .params.pipe(takeUntilDestroyed())
      .subscribe((params) => {
        this.movieId.set(Number(params['id']));
        this.loadMovie();
        this.countShowtimes();
      });
  }

  protected countShowtimes(): void {
    this.showtimeCount.set(null);
    this.showtimeApi.getByMovie(this.movieId()).subscribe({
      next: (showtimes) => this.showtimeCount.set(showtimes.length),
      error: (error) => {
        console.error('Error al obtener conteo de funciones:', error);
        this.showtimeCount.set(0);
      }
    });
  }

  private loadMovie(): void {
    this.movieApi.getById(this.movieId()).subscribe((movie) => {
      if (movie) {
        this.movie.set(movie);
        this.pageTitle.set(movie.titulo);
        this.recordView(movie);
        return;
      }
      this.router.navigate(['/movies'], { replaceUrl: true });
      this.toaster.showError('Película no encontrada');
    });
  }

  protected buyTickets(): void {
    this.router.navigate(['/ticket-purchase', this.movieId()]);
  }

  private recordView(movie: Movie): void {
    const user = this.auth.user();
    if (!user) return;

    this.historyApi
      .add(user.id, {
        peliculaId: this.movieId(),
        titulo: movie.titulo,
        poster: movie.poster,
        genero: movie.genero,
        anio: movie.anio,
        fechaVista: new Date().toISOString(),
        tipoAccion: 'vista'
      })
      .subscribe();
  }
}
