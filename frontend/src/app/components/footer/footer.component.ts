import { Component,ChangeDetectionStrategy } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
    selector: 'app-footer',
    templateUrl: './footer.component.html',
    changeDetection: ChangeDetectionStrategy.Eager,
    styleUrl: './footer.component.css',
    imports: [RouterLink]
})
export class FooterComponent {
  readonly anio = new Date().getFullYear();

}
