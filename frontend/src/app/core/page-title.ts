import { Injectable, inject } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterStateSnapshot, TitleStrategy } from '@angular/router';

/** «Cartelera | Parky Films». Una ficha pone el nombre de la película cuando lo sabe */
@Injectable({ providedIn: 'root' })
export class PageTitle extends TitleStrategy {
  private readonly title = inject(Title);

  override updateTitle(snapshot: RouterStateSnapshot): void {
    this.set(this.buildTitle(snapshot));
  }

  set(name?: string): void {
    this.title.setTitle(name ? `${name} | Parky Films` : 'Parky Films');
  }
}
