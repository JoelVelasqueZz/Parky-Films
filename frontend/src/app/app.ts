import { ChangeDetectionStrategy, Component, ElementRef, inject, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Navbar } from './core/layout/navbar/navbar';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { Toast } from './shared/toast/toast';
import { ConfirmDialog } from './shared/confirm/confirm-dialog';
import { HoldBar } from './features/booking/hold-bar/hold-bar';
import { Footer } from './core/layout/footer/footer';

@Component({
  selector: 'app-root',
  templateUrl: './app.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './app.css',
  imports: [Navbar, HoldBar, RouterOutlet, Toast, ConfirmDialog, Footer]
})
export class App {
  private readonly content = viewChild.required<ElementRef<HTMLElement>>('content');
  private page?: string;

  constructor() {
    // Al cambiar de página el foco va al contenido: un lector de pantalla empieza a leer ahí y no en el menú
    inject(Router)
      .events.pipe(takeUntilDestroyed())
      .subscribe((event) => {
        if (!(event instanceof NavigationEnd)) return;
        const page = event.urlAfterRedirects.split(/[?#]/)[0];
        if (this.page && this.page !== page) this.focusContent();
        this.page = page;
      });
  }

  protected focusContent(): void {
    this.content().nativeElement.focus({ preventScroll: true });
  }
}
