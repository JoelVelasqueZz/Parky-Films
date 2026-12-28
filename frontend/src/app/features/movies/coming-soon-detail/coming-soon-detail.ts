import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';

import { AuthSession } from '../../../core/auth/auth-session';
import { dateOnly } from '../../../shared/dates';
import { ImageFallback } from '../../../shared/poster';
import { PosterTint } from '../../../shared/poster-tint';
import { ComingSoonApi, ComingSoonMovie } from '../coming-soon-api';

@Component({
  selector: 'app-coming-soon-detail',
  templateUrl: './coming-soon-detail.html',
  styleUrl: './coming-soon-detail.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PosterTint, ImageFallback, RouterLink]
})
export class ComingSoonDetail implements OnInit {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private comingSoonApi = inject(ComingSoonApi);
  private sanitizer = inject(DomSanitizer);
  protected readonly auth = inject(AuthSession);

  protected readonly movie = signal<ComingSoonMovie | null>(null);
  protected readonly trailerUrl = computed(() => {
    const trailer = this.movie()?.trailer;
    return trailer
      ? this.sanitizer.bypassSecurityTrustResourceUrl(`https://www.youtube.com/embed/${trailer}?autoplay=0&rel=0`)
      : null;
  });

  ngOnInit(): void {
    const id = Number(this.route.snapshot.paramMap.get('id'));
    this.comingSoonApi.getById(id).subscribe((movie) => {
      if (movie) this.movie.set(movie);
      else this.router.navigate(['/coming-soon']);
    });
  }

  protected releaseDate(date: string): string {
    return dateOnly(date).toLocaleDateString('es-ES', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    });
  }

  protected remind(movie: ComingSoonMovie): void {
    alert(`¡Te recordaremos cuando "${movie.titulo}" esté disponible!`);
  }

  protected share(movie: ComingSoonMovie): void {
    if (!navigator.share) {
      alert('Función de compartir no disponible en este navegador');
      return;
    }
    navigator.share({
      title: movie.titulo,
      text: `¡No te pierdas ${movie.titulo} - Estreno ${this.releaseDate(movie.fechaEstreno)}!`,
      url: window.location.href
    });
  }
}
