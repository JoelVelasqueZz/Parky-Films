import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';

import { environment } from '../../../../environments/environment';
import { ApiResponse } from '../../../core/http/api-response';
import { SystemSetting } from './settings';

/** La API devuelve cada valor con su tipo; en los campos se trabaja con texto */
type StoredSetting = Omit<SystemSetting, 'valor'> & { valor: unknown; asientosActualizados?: number };

const toSetting = (row: StoredSetting): SystemSetting => ({
  id: row.id,
  clave: row.clave,
  valor: String(row.valor),
  descripcion: row.descripcion || row.clave,
  tipo: row.tipo,
  fechaActualizacion: row.fechaActualizacion
});

@Injectable({ providedIn: 'root' })
export class SettingsApi {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/admin/config`;

  getAll(): Observable<SystemSetting[]> {
    return this.http.get<ApiResponse<StoredSetting[]>>(this.url).pipe(map(({ data }) => data.map(toSetting)));
  }

  /** `updatedSeats`: asientos VIP libres que cambiaron de precio al guardar */
  update(clave: string, valor: string): Observable<{ setting: SystemSetting; updatedSeats?: number }> {
    return this.http
      .put<ApiResponse<StoredSetting>>(`${this.url}/${clave}`, { valor })
      .pipe(map(({ data }) => ({ setting: toSetting(data), updatedSeats: data.asientosActualizados })));
  }
}
