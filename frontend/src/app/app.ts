import { Component,ChangeDetectionStrategy } from '@angular/core';
import { Navbar } from './core/layout/navbar/navbar';
import { RouterOutlet } from '@angular/router';
import { Toast } from './shared/toast/toast';
import { Footer } from './core/layout/footer/footer';

@Component({
    selector: 'app-root',
    templateUrl: './app.html',
    changeDetection: ChangeDetectionStrategy.Eager,
    styleUrl: './app.css',
    imports: [Navbar, RouterOutlet, Toast, Footer]
})
export class App {
}
