import { ChangeDetectionStrategy, Component, computed, inject, input, linkedSignal } from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';

/** El tráiler de YouTube. No se pide nada a YouTube hasta que alguien pulsa para verlo */
@Component({
  selector: 'app-trailer',
  template: `
    @if (playing()) {
      <iframe
        [src]="url()"
        [title]="'Tráiler de ' + title()"
        allow="autoplay; encrypted-media; picture-in-picture"
        referrerpolicy="strict-origin-when-cross-origin"
        allowfullscreen
      ></iframe>
    } @else {
      <img [src]="poster()" alt="" loading="lazy" />
      <button type="button" class="btn btn-primary btn-lg" (click)="playing.set(true)">
        <i class="fas fa-play" aria-hidden="true"></i> Ver el tráiler
      </button>
      <small>Se abre desde YouTube</small>
    }
  `,
  styles: `
    :host {
      position: relative;
      display: grid;
      place-content: center;
      justify-items: center;
      gap: var(--s-2);
      aspect-ratio: 16 / 9;
      border-radius: var(--r-panel);
      overflow: hidden;
      isolation: isolate;
      background: var(--sala);
      color: #fff;
    }
    iframe,
    img {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      border: 0;
    }
    img {
      z-index: -1;
      object-fit: cover;
      opacity: 0.35;
      filter: blur(6px);
      scale: 1.05;
    }
  `,
  host: { class: 'sala' },
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class Trailer {
  private readonly sanitizer = inject(DomSanitizer);

  /** Código del video, no su dirección */
  readonly video = input.required<string>();
  readonly title = input.required<string>();
  readonly poster = input.required<string>();

  protected readonly playing = linkedSignal({ source: this.video, computation: () => false });
  protected readonly url = computed(() =>
    this.sanitizer.bypassSecurityTrustResourceUrl(
      `https://www.youtube-nocookie.com/embed/${encodeURIComponent(this.video())}?autoplay=1&rel=0`
    )
  );
}
