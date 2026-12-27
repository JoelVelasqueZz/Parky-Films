import { Component,ChangeDetectionStrategy } from '@angular/core';
import { NavbarComponent } from './core/layout/navbar/navbar';
import { RouterOutlet } from '@angular/router';
import { ToastComponent } from './shared/toast/toast';
import { FooterComponent } from './core/layout/footer/footer';

@Component({
    selector: 'app-root',
    templateUrl: './app.html',
    changeDetection: ChangeDetectionStrategy.Eager,
    styleUrl: './app.css',
    imports: [NavbarComponent, RouterOutlet, ToastComponent, FooterComponent]
})
export class AppComponent {
}
