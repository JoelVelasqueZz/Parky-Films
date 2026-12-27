import { TestBed } from '@angular/core/testing';

import { appTestingModule } from '../testing/test-providers';
import { App } from './app';

describe('App', () => {
  it('muestra el menú, el contenido, los avisos y el pie', async () => {
    await TestBed.configureTestingModule(appTestingModule).compileComponents();
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();

    const page = fixture.nativeElement as HTMLElement;
    for (const selector of ['app-navbar', 'router-outlet', 'app-toast', 'app-footer']) {
      expect(page.querySelector(selector), selector).not.toBeNull();
    }
  });
});
