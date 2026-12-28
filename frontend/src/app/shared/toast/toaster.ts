import { Injectable, signal } from '@angular/core';

const MAX_VISIBLE = 3;

/** Avisos que aparecen un momento en la esquina */
@Injectable({
  providedIn: 'root'
})
export class Toaster {
  private readonly list = signal<ToastMessage[]>([]);
  readonly toasts = this.list.asReadonly();

  showSuccess(message: string, duration = 4000): void {
    this.show('success', 'fas fa-check-circle', message, duration);
  }

  showError(message: string, duration = 5000): void {
    this.show('error', 'fas fa-times-circle', message, duration);
  }

  showWarning(message: string, duration = 4000): void {
    this.show('warning', 'fas fa-exclamation-triangle', message, duration);
  }

  showInfo(message: string, duration = 4000): void {
    this.show('info', 'fas fa-info-circle', message, duration);
  }

  remove(id: string): void {
    this.list.update((toasts) => toasts.filter((toast) => toast.id !== id));
  }

  private show(type: ToastMessage['type'], icon: string, message: string, duration: number): void {
    const id = crypto.randomUUID();
    // El mismo aviso no se repite, y los más antiguos ceden su sitio
    this.list.update((toasts) => [
      ...toasts.filter((toast) => toast.message !== message).slice(1 - MAX_VISIBLE),
      { id, type, icon, message, duration }
    ]);
    setTimeout(() => this.remove(id), duration);
  }
}

export interface ToastMessage {
  id: string;
  message: string;
  type: 'success' | 'error' | 'warning' | 'info';
  duration: number;
  icon: string;
}
