import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';

import { rejectionReason } from '../../../core/http/api-error';
import { Toaster } from '../../../shared/toast/toaster';
import { StaffApi, TodayShow } from '../staff-api';

/** Las funciones de hoy, cuántos entraron en cada una y el canje de códigos de recompensa */
@Component({
  selector: 'app-staff-home',
  templateUrl: './staff-home.html',
  styleUrls: ['./staff-home.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, RouterLink]
})
export class StaffHome {
  private readonly staffApi = inject(StaffApi);
  private readonly toaster = inject(Toaster);

  protected readonly shows = signal<TodayShow[] | null>(null);
  protected readonly failed = signal(false);
  protected readonly redeeming = signal(false);
  protected readonly code = new FormControl('', { nonNullable: true });

  constructor() {
    this.load();
  }

  protected load(): void {
    this.failed.set(false);
    this.staffApi.getToday().subscribe({
      // Las que ya terminaron quedan al final
      next: (shows) => this.shows.set([...shows.filter((s) => !s.terminada), ...shows.filter((s) => s.terminada)]),
      error: () => this.failed.set(true)
    });
  }

  protected redeem(): void {
    const code = this.code.value.trim().toUpperCase();
    if (!code || this.redeeming()) return;
    this.redeeming.set(true);
    this.staffApi.redeem(code).subscribe({
      next: () => {
        this.redeeming.set(false);
        this.code.reset();
        this.toaster.showSuccess(`Código ${code} canjeado. Entrega la recompensa.`);
      },
      error: (error) => {
        this.redeeming.set(false);
        this.toaster.showError(rejectionReason(error, 'No se pudo canjear el código'));
      }
    });
  }
}
