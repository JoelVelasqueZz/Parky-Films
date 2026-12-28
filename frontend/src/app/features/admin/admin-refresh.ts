import { Injectable } from '@angular/core';
import { Subject } from 'rxjs';

/** El botón «Actualizar» del panel: la sección abierta vuelve a pedir sus datos */
@Injectable({ providedIn: 'root' })
export class AdminRefresh {
  private readonly requests = new Subject<void>();
  readonly requested = this.requests.asObservable();

  request(): void {
    this.requests.next();
  }
}
