import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DomSanitizer } from '@angular/platform-browser';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';

import { AuthSession } from '../../../core/auth/auth-session';
import { ImageFallback } from '../../../shared/poster';
import { PosterTint } from '../../../shared/poster-tint';
import { Toaster } from '../../../shared/toast/toaster';
import { UserApi } from '../../account/user-api';
import { AdminShowtimes } from '../../admin/showtimes/admin-showtimes';
import { ShowtimeApi } from '../../booking/showtime-api';
import { Comments } from '../../comments/comments/comments';
import { Movie, MovieApi } from '../movie-api';

@Component({
  selector: 'app-movie-detail',
  templateUrl: './movie-detail.html',
  styleUrl: './movie-detail.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PosterTint, ImageFallback, RouterLink, AdminShowtimes, Comments, DecimalPipe]
})
export class MovieDetail {
  private movieApi = inject(MovieApi);
  private showtimeApi = inject(ShowtimeApi);
  private userApi = inject(UserApi);
  private router = inject(Router);
  private sanitizer = inject(DomSanitizer);
  private toaster = inject(Toaster);
  protected readonly auth = inject(AuthSession);

  protected readonly movieId = signal(-1);
  protected readonly movie = signal<Movie | null>(null);
  protected readonly showtimeCount = signal<number | null>(null);
  protected readonly showShowtimes = signal(false);

  protected readonly trailerUrl = computed(() => {
    const trailer = this.movie()?.trailer;
    return trailer ? this.sanitizer.bypassSecurityTrustResourceUrl(`https://www.youtube.com/embed/${trailer}`) : null;
  });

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
    this.showtimeApi.getFunctionsByMovie(this.movieId()).subscribe({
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
        this.recordView(movie);
        return;
      }
      setTimeout(() => {
        this.router.navigate(['/movies']);
        this.toaster.showError('Película no encontrada');
      }, 3000);
    });
  }

  protected buyTickets(): void {
    this.router.navigate(['/ticket-purchase', this.movieId()]);
  }

  private recordView(movie: Movie): void {
    const user = this.auth.user();
    if (!user) return;

    this.userApi
      .addToHistory(user.id, {
        peliculaId: this.movieId(),
        titulo: movie.titulo,
        poster: movie.poster,
        genero: movie.genero,
        anio: movie.anio,
        fechaVista: new Date().toISOString(),
        tipoAccion: 'vista'
      })
      .subscribe({ error: (error) => console.error('Error al registrar vista:', error) });
  }
}
