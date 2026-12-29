import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  inject,
  signal,
  viewChild
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';

import { rejectionReason } from '../../../core/http/api-error';
import { LANGUAGE_LABELS, Language, ShowtimeApi } from '../../booking/showtime-api';
import { StaffApi, TicketCheck, TicketResult } from '../staff-api';

/** El resultado se distingue por el icono y el título, además del color */
const RESULTS: Record<TicketResult, { title: string; icon: string; tone: 'bien' | 'espera' | 'mal' }> = {
  valida: { title: 'Puede pasar', icon: 'fa-circle-check', tone: 'bien' },
  ya_usada: { title: 'Ya se usó', icon: 'fa-clone', tone: 'mal' },
  temprano: { title: 'Muy temprano', icon: 'fa-clock', tone: 'espera' },
  terminada: { title: 'La función terminó', icon: 'fa-flag-checkered', tone: 'mal' },
  cancelada: { title: 'Cancelada', icon: 'fa-ban', tone: 'mal' },
  falsa: { title: 'Código falso', icon: 'fa-triangle-exclamation', tone: 'mal' }
};

/** Con estas clasificaciones hay un mínimo de edad que se comprueba en la puerta */
const AGE_CHECK: Record<string, number> = { '12+': 12, '15+': 15, '18+': 18 };

const TICKET_NAMES: Record<string, [string, string]> = {
  adulto: ['adulto', 'adultos'],
  nino: ['niño', 'niños'],
  tercera_edad: ['de tercera edad', 'de tercera edad'],
  discapacidad: ['con discapacidad', 'con discapacidad']
};

/** Lee la entrada con la cámara o con el código escrito y dice si puede pasar */
@Component({
  selector: 'app-ticket-validator',
  templateUrl: './ticket-validator.html',
  styleUrls: ['./ticket-validator.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule]
})
export class TicketValidator {
  private readonly staffApi = inject(StaffApi);
  private readonly video = viewChild<ElementRef<HTMLVideoElement>>('video');
  private readonly input = viewChild<ElementRef<HTMLInputElement>>('input');
  private readonly catalog = toSignal(inject(ShowtimeApi).getCatalog());

  protected readonly code = new FormControl('', { nonNullable: true });
  protected readonly checking = signal(false);
  protected readonly check = signal<TicketCheck | null>(null);
  protected readonly error = signal('');
  protected readonly scanning = signal(false);
  protected readonly cameraError = signal('');

  protected readonly result = computed(() => {
    const check = this.check();
    return check && RESULTS[check.resultado];
  });

  protected readonly types = computed(() =>
    Object.entries(this.check()?.tipos ?? {})
      .filter(([, count]) => count > 0)
      .map(([type, count]) => `${count} ${TICKET_NAMES[type]?.[count === 1 ? 0 : 1] ?? type}`)
      .join(' y ')
  );

  /** Las tarifas reducidas se comprueban con documento */
  protected readonly reducedFare = computed(() => {
    const tipos = this.check()?.tipos ?? {};
    return (tipos['nino'] ?? 0) + (tipos['tercera_edad'] ?? 0) + (tipos['discapacidad'] ?? 0) > 0;
  });

  protected readonly rating = computed(() => {
    const id = this.check()?.funcion?.clasificacion;
    if (!id) return null;
    const age = AGE_CHECK[id];
    const info = this.catalog()?.clasificaciones.find((item) => item.id === id);
    return { id, age, text: age ? `Pide cédula o carné: desde ${age} años.` : (info?.explicacion ?? '') };
  });

  private stream: MediaStream | null = null;
  private timer?: ReturnType<typeof setTimeout>;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.stopCamera());
  }

  protected clock(value?: string): string {
    return value ? new Date(value).toLocaleTimeString('es-EC', { hour: '2-digit', minute: '2-digit' }) : '';
  }

  protected language(id: string): string {
    return LANGUAGE_LABELS[id as Language] ?? id;
  }

  protected submit(): void {
    this.validate(this.code.value.trim());
  }

  protected next(): void {
    this.check.set(null);
    this.error.set('');
    this.code.reset();
    // Con un lector de mano, el siguiente código se escribe solo en el campo
    setTimeout(() => this.input()?.nativeElement.focus());
  }

  private validate(code: string): void {
    if (!code || this.checking()) return;
    this.checking.set(true);
    this.check.set(null);
    this.error.set('');
    this.staffApi.validate(code).subscribe({
      next: (check) => {
        this.checking.set(false);
        this.check.set(check);
        this.code.reset();
      },
      error: (error) => {
        this.checking.set(false);
        this.error.set(rejectionReason(error, 'No se pudo comprobar la entrada. Inténtalo otra vez.'));
      }
    });
  }

  // ---------- cámara ----------

  protected async startCamera(): Promise<void> {
    this.cameraError.set('');
    this.check.set(null);
    this.scanning.set(true);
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
      const read = () => {
        if (!this.stream) return;
        if (video.videoWidth) {
          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;
          context.drawImage(video, 0, 0);
          const { data, width, height } = context.getImageData(0, 0, canvas.width, canvas.height);
          const found = jsQR(data, width, height)?.data;
          if (found) {
            this.stopCamera();
            return this.validate(found);
          }
        }
        this.timer = setTimeout(read, 200);
      };
      read();
    } catch {
      this.stopCamera();
      this.cameraError.set('No se pudo usar la cámara. Escribe el código que está debajo del QR.');
    }
  }

  protected stopCamera(): void {
    clearTimeout(this.timer);
    this.stream?.getTracks().forEach((track) => track.stop());
    this.stream = null;
    this.scanning.set(false);
  }
}
