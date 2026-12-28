import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../../core/http/api-response';

export interface Rates {
  impuestoPorcentaje: number;
  cargoServicioPorcentaje: number;
  precioVipMultiplicador: number;
  puntosPorDolar: number;
  puntosBienvenida: number;
  precioEntradaBase: number;
  compraMaxEntradas: number;
  cancelacionMinutos: number;
  entradaNinoPorcentaje: number;
  entradaTerceraEdadPorcentaje: number;
  entradaDiscapacidadPorcentaje: number;
}

/**
 * Tarifas que el administrador define en Configuración. Sirven para mostrar: lo que se cobra lo calcula el servidor.
 * Se muestran valores por defecto hasta que responde el servidor; después el cliente usa los reales.
 */
@Injectable({ providedIn: 'root' })
export class Pricing {
  private http = inject(HttpClient);

  private readonly current = signal<Rates>({
    impuestoPorcentaje: 8,
    cargoServicioPorcentaje: 5,
    precioVipMultiplicador: 1.5,
    puntosPorDolar: 1,
    puntosBienvenida: 50,
    precioEntradaBase: 8.5,
    compraMaxEntradas: 10,
    cancelacionMinutos: 60,
    entradaNinoPorcentaje: 75,
    entradaTerceraEdadPorcentaje: 50,
    entradaDiscapacidadPorcentaje: 50
  });

  readonly rates = this.current.asReadonly();

  constructor() {
    this.refresh();
  }

  refresh(): void {
    this.http.get<ApiResponse<Rates>>(`${environment.apiUrl}/config/tarifas`).subscribe({
      next: (r) => {
        if (r?.data) this.current.update((rates) => ({ ...rates, ...r.data }));
      },
      error: () => {
        /* se conservan los valores por defecto */
      }
    });
  }
}
