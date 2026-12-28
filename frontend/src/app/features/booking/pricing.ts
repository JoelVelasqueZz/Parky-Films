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
}

export interface Totals {
  subtotal: number;
  serviceFee: number;
  taxes: number;
  total: number;
}

/**
 * Tarifas que el administrador define en Configuración (impuestos, cargo por servicio, multiplicador VIP).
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
    precioEntradaBase: 8.5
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

  serviceFee(subtotal: number): number {
    return subtotal * (this.rates().cargoServicioPorcentaje / 100);
  }

  taxes(subtotal: number): number {
    return (subtotal + this.serviceFee(subtotal)) * (this.rates().impuestoPorcentaje / 100);
  }

  totals(subtotal: number): Totals {
    const fee = this.serviceFee(subtotal);
    const taxes = this.taxes(subtotal);
    const round = (n: number) => Math.round(n * 100) / 100;
    return {
      subtotal: round(subtotal),
      serviceFee: round(fee),
      taxes: round(taxes),
      total: round(subtotal + fee + taxes)
    };
  }

  vipPrice(basePrice: number): number {
    return Math.round(basePrice * this.rates().precioVipMultiplicador * 100) / 100;
  }
}
