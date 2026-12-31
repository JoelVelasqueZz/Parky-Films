import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  output,
  signal,
  viewChild
} from '@angular/core';

/** Un botón que abre la cámara y avisa con el texto del primer QR que lee */
@Component({
  selector: 'app-qr-scanner',
  template: `
    <button type="button" class="btn btn-outline-secondary" (click)="scanning() ? stop() : start()">
      <i class="fas" [class]="scanning() ? 'fa-xmark' : 'fa-camera'" aria-hidden="true"></i>
      {{ scanning() ? 'Cerrar la cámara' : 'Leer el QR con la cámara' }}
    </button>
    <video #video [hidden]="!scanning()" playsinline muted aria-label="Vista de la cámara"></video>
    @if (failed()) {
      <p role="alert">No se pudo usar la cámara. Escribe el código que está debajo del QR.</p>
    }
  `,
  styles: `
    button {
      width: 100%;
      margin-top: var(--s-3);
    }
    video {
      width: 100%;
      margin-top: var(--s-3);
      border-radius: var(--r-panel);
    }
    p {
      margin: var(--s-3) 0 0;
      color: var(--peligro);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class QrScanner {
  readonly opened = output<void>();
  readonly read = output<string>();

  private readonly video = viewChild<ElementRef<HTMLVideoElement>>('video');
  protected readonly scanning = signal(false);
  protected readonly failed = signal(false);

  private stream: MediaStream | null = null;
  private timer?: ReturnType<typeof setTimeout>;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.stop());
  }

  protected async start(): Promise<void> {
    this.failed.set(false);
    this.scanning.set(true);
    this.opened.emit();
    try {
      // El lector se descarga solo si alguien usa la cámara
      const [{ default: jsQR }, stream] = await Promise.all([
        import('jsqr'),
        navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } })
      ]);
      const video = this.video()?.nativeElement;
      if (!video || !this.scanning()) return stream.getTracks().forEach((track) => track.stop());
      this.stream = stream;
      video.srcObject = stream;
      await video.play();

      const canvas = document.createElement('canvas');
      const context = canvas.getContext('2d', { willReadFrequently: true })!;
      const look = () => {
        if (!this.stream) return;
        if (video.videoWidth) {
          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;
          context.drawImage(video, 0, 0);
          const { data, width, height } = context.getImageData(0, 0, canvas.width, canvas.height);
          const found = jsQR(data, width, height)?.data;
          if (found) {
            this.stop();
            return this.read.emit(found);
          }
        }
        this.timer = setTimeout(look, 200);
      };
      look();
    } catch {
      this.stop();
      this.failed.set(true);
    }
  }

  protected stop(): void {
    clearTimeout(this.timer);
    this.stream?.getTracks().forEach((track) => track.stop());
    this.stream = null;
    this.scanning.set(false);
  }
}
