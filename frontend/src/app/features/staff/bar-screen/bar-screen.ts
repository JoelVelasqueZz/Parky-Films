import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';

import { BarOrderApi, BarScreen as Screen } from '../../bar/bar-order-api';

/** Lo que se deja a la vista en el mostrador: el QR que cambia solo */
@Component({
  selector: 'app-bar-screen',
  template: `
    <div class="pantalla">
      <h1>Pide tu pedido</h1>
      <p>Escanea este código con la cámara de tu teléfono</p>
      @if (screen(); as current) {
        <img [src]="current.qr" width="320" height="320" alt="Código QR del bar" />
        <p class="codigo">{{ current.codigo }}</p>
        <p class="ayuda">O escríbelo en «Retirar en el bar». Cambia cada pocos segundos.</p>
      } @else if (failed()) {
        <p class="alert alert-danger" role="alert">Sin conexión. Se reintenta solo.</p>
      } @else {
        <div class="spinner-border" role="status"><span class="visually-hidden">Cargando…</span></div>
      }
    </div>
  `,
  styles: `
    .pantalla {
      display: flex;
      flex-direction: column;
      align-items: center;
      text-align: center;
    }
    img {
      width: min(320px, 80vw);
      height: auto;
      border-radius: var(--s-2);
    }
    .codigo {
      margin: var(--s-3) 0 0;
      font-size: 2.5rem;
      font-weight: 800;
      letter-spacing: 0.3em;
    }
    .ayuda {
      color: var(--niebla);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class BarScreen {
  private readonly api = inject(BarOrderApi);
  private timer?: ReturnType<typeof setTimeout>;
  private closed = false;

  protected readonly screen = signal<Screen | null>(null);
  protected readonly failed = signal(false);

  constructor() {
    this.load();
    inject(DestroyRef).onDestroy(() => {
      this.closed = true;
      clearTimeout(this.timer);
    });
  }

  private load(): void {
    this.api.screen().subscribe({
      next: (screen) => {
        this.failed.set(false);
        this.screen.set(screen);
        this.wait(screen.segundos);
      },
      error: () => {
        this.failed.set(true);
        this.screen.set(null); // un código viejo no sirve: mejor no mostrarlo
        this.wait(5);
      }
    });
  }

  private wait(seconds: number): void {
    if (!this.closed) this.timer = setTimeout(() => this.load(), Math.max(seconds, 1) * 1000);
  }
}
