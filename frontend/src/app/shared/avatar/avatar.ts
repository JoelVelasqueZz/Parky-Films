import { ChangeDetectionStrategy, Component, computed, input, linkedSignal } from '@angular/core';

/** Colores que se pueden elegir; todos se leen con letra blanca */
export const AVATAR_COLORS = ['#0b5c3f', '#2f5d73', '#8a3b12', '#6b2d5c', '#4a4e9c', '#7a5200'];

/**
 * La foto de Google o la inicial sobre un color: el elegido o uno que sale del nombre.
 * `avatar` es la dirección de una foto o un color. El tamaño lo pone quien lo usa, con `--lado`.
 */
@Component({
  selector: 'app-avatar',
  template: `{{ initial() }}
    @if (photo(); as url) {
      <img [src]="url" alt="" referrerpolicy="no-referrer" (error)="photo.set(null)" />
    }`,
  styles: `
    :host {
      position: relative;
      display: grid;
      flex: none;
      place-items: center;
      width: var(--lado, 42px);
      height: var(--lado, 42px);
      border-radius: 50%;
      overflow: hidden;
      color: #fff;
      font-size: calc(var(--lado, 42px) * 0.42);
      font-weight: 650;
      line-height: 1;
      text-transform: uppercase;
    }
    img {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      object-fit: cover;
    }
  `,
  host: { 'aria-hidden': 'true', '[style.background]': 'color()' },
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class Avatar {
  readonly name = input<string | null | undefined>('');
  readonly avatar = input<string | null | undefined>('');

  protected readonly initial = computed(() => this.name()?.trim().charAt(0) || '?');
  protected readonly color = computed(() => {
    const chosen = this.avatar();
    if (chosen?.startsWith('#')) return chosen;
    const sum = [...(this.name() ?? '')].reduce((total, letter) => total + letter.charCodeAt(0), 0);
    return AVATAR_COLORS[sum % AVATAR_COLORS.length];
  });
  /** Las cuentas antiguas guardan una imagen de ui-avatars.com, que recibía el nombre: ya no se pide */
  protected readonly photo = linkedSignal(() => {
    const avatar = this.avatar();
    return avatar?.startsWith('https://') && !avatar.startsWith('https://ui-avatars.com/') ? avatar : null;
  });
}
