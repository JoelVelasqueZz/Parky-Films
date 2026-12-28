import { Component, ChangeDetectionStrategy } from '@angular/core';
import { Navbar } from './core/layout/navbar/navbar';
import { RouterOutlet } from '@angular/router';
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
export class App {}
