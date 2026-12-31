import { Injectable, signal } from '@angular/core';

export interface Question {
  title: string;
  /** Un párrafo por línea */
  lines: string[];
  accept: string;
  /** Sin él es solo un aviso, con un único botón */
  reject?: string;
}

/** Pregunta antes de una acción. La ventana está en `ConfirmDialog`, una sola para toda la app */
@Injectable({ providedIn: 'root' })
export class Confirmer {
  private readonly pending = signal<Question | null>(null);
  readonly question = this.pending.asReadonly();
  private resolve?: (accepted: boolean) => void;

  ask(question: Question): Promise<boolean> {
    this.answer(false); // una pregunta nueva descarta la anterior
    this.pending.set(question);
    return new Promise((resolve) => (this.resolve = resolve));
  }

  confirm(title: string, accept: string, ...lines: string[]): Promise<boolean> {
    return this.ask({ title, lines, accept, reject: 'Cancelar' });
  }

  tell(title: string, ...lines: string[]): void {
    void this.ask({ title, lines, accept: 'Entendido' });
  }

  answer(accepted: boolean): void {
    this.pending.set(null);
    this.resolve?.(accepted);
    this.resolve = undefined;
  }
}
