import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';

import { AuthSession } from '../../../core/auth/auth-session';
import { PageTitle } from '../../../core/page-title';
import { dateOnly } from '../../../shared/dates';
import { downloadFile } from '../../../shared/download';
import { ImageFallback } from '../../../shared/poster';
import { PosterTint } from '../../../shared/poster-tint';
import { Toaster } from '../../../shared/toast/toaster';
import { Trailer } from '../../../shared/trailer/trailer';
import { ComingSoonApi, ComingSoonMovie } from '../coming-soon-api';

@Component({
  selector: 'app-coming-soon-detail',
  templateUrl: './coming-soon-detail.html',
  styleUrl: './coming-soon-detail.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PosterTint, Trailer, ImageFallback, RouterLink]
})
export class ComingSoonDetail implements OnInit {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private comingSoonApi = inject(ComingSoonApi);
  private toaster = inject(Toaster);
  private pageTitle = inject(PageTitle);
  protected readonly auth = inject(AuthSession);

  protected readonly movie = signal<ComingSoonMovie | null>(null);
  ngOnInit(): void {
    const id = Number(this.route.snapshot.paramMap.get('id'));
    this.comingSoonApi.getById(id).subscribe((movie) => {
      if (!movie) return void this.router.navigate(['/coming-soon'], { replaceUrl: true });
      this.movie.set(movie);
      this.pageTitle.set(movie.titulo);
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

  /** Un archivo de calendario con el estreno como evento de todo el día */
  protected saveDate(movie: ComingSoonMovie): void {
    const day = movie.fechaEstreno.substring(0, 10).replaceAll('-', '');
    const event = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Parky Films//ES',
      'BEGIN:VEVENT',
      `UID:estreno-${movie.id}@parkyfilms`,
      `DTSTAMP:${day}T000000Z`,
      `DTSTART;VALUE=DATE:${day}`,
      `SUMMARY:Estreno de ${movie.titulo.replace(/[\\,;]/g, '\\$&')}`,
      'END:VEVENT',
      'END:VCALENDAR',
      ''
    ].join('\r\n');
    downloadFile(new Blob([event], { type: 'text/calendar' }), 'estreno.ics');
  }

  protected share(movie: ComingSoonMovie): void {
    if (!navigator.share) {
      navigator.clipboard.writeText(window.location.href).then(
        () => this.toaster.showSuccess('Enlace copiado'),
        () => this.toaster.showError('Este navegador no permite compartir. Copia la dirección de la página.')
      );
      return;
    }
    navigator.share({
      title: movie.titulo,
      text: `¡No te pierdas ${movie.titulo} - Estreno ${this.releaseDate(movie.fechaEstreno)}!`,
      url: window.location.href
    });
  }
}
