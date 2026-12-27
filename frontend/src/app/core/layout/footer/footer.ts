import { Component,ChangeDetectionStrategy } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
    selector: 'app-footer',
    templateUrl: './footer.html',
    changeDetection: ChangeDetectionStrategy.Eager,
    styleUrl: './footer.css',
    imports: [RouterLink]
})
export class FooterComponent {
  readonly anio = new Date().getFullYear();

}
