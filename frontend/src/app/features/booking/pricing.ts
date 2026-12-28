import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../environments/environment';

export interface Tarifas {
  impuestoPorcentaje: number;
  cargoServicioPorcentaje: number;
  precioVipMultiplicador: number;
  puntosPorDolar: number;
  puntosBienvenida: number;
  precioEntradaBase: number;
}

export interface TotalesCalculados {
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

  private _tarifas: Tarifas = {
    impuestoPorcentaje: 8,
    cargoServicioPorcentaje: 5,
    precioVipMultiplicador: 1.5,
    puntosPorDolar: 1,
    puntosBienvenida: 50,
    precioEntradaBase: 8.5
  };

  constructor() {
    this.refrescar();
  }

  get tarifas(): Tarifas {
    return this._tarifas;
  }

  refrescar(): void {
    this.http.get<{ data: Tarifas }>(`${environment.apiUrl}/config/tarifas`).subscribe({
      next: (r) => {
        if (r?.data) this._tarifas = { ...this._tarifas, ...r.data };
      },
      error: () => {
        /* se conservan los valores por defecto */
      }
    });
  }

  cargoServicio(subtotal: number): number {
    return subtotal * (this._tarifas.cargoServicioPorcentaje / 100);
  }

  impuestos(subtotal: number): number {
    return (subtotal + this.cargoServicio(subtotal)) * (this._tarifas.impuestoPorcentaje / 100);
  }

  calcular(subtotal: number): TotalesCalculados {
    const cargo = this.cargoServicio(subtotal);
    const imp = this.impuestos(subtotal);
    const r = (n: number) => Math.round(n * 100) / 100;
    return { subtotal: r(subtotal), serviceFee: r(cargo), taxes: r(imp), total: r(subtotal + cargo + imp) };
  }

  precioVip(precioBase: number): number {
    return Math.round(precioBase * this._tarifas.precioVipMultiplicador * 100) / 100;
  }
}
