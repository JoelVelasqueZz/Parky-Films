import { CurrencyPipe } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';

import { environment } from '../../../../../environments/environment';
import { ApiResponse } from '../../../../core/http/api-response';
import { shortDate } from '../../../booking/ticket-store';

interface Showtime {
  funcionId: string;
  pelicula: string;
  fecha: string;
  hora: string;
  sala: string;
  capacidad: number;
  vendidas: number;
  porcentaje: number;
  ingresos: number;
}

interface Occupancy {
  resumen: { funciones: number; vendidas: number; capacidad: number; porcentaje: number; ingresos: number };
  funciones: Showtime[];
}

/** Cuánto se llena cada función, de la semana pasada a la que viene. Solo cuentan las compras que siguen en pie */
@Component({
  selector: 'app-occupancy',
  templateUrl: './occupancy.html',
  styleUrls: ['../admin-dashboard.css', './occupancy.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CurrencyPipe]
})
export class OccupancyReport {
  protected readonly report = signal<Occupancy | null>(null);
  protected readonly failed = signal(false);
  protected readonly shortDate = shortDate;
  /** Las funciones sin ventas alargan la tabla sin decir nada: se ven a pedido */
  protected readonly all = signal(false);

  constructor() {
    inject(HttpClient)
      .get<ApiResponse<Occupancy>>(`${environment.apiUrl}/reports/ocupacion`)
      .subscribe({
        next: ({ data }) => this.report.set(data),
        error: () => this.failed.set(true)
      });
  }

  protected rows(report: Occupancy): Showtime[] {
    return this.all() ? report.funciones : report.funciones.filter((showtime) => showtime.vendidas > 0);
  }
}
