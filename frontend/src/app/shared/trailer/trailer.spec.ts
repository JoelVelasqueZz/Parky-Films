import { TestBed } from '@angular/core/testing';

import { Trailer } from './trailer';

describe('Trailer', () => {
  it('no carga YouTube hasta que alguien pulsa', async () => {
    const fixture = TestBed.createComponent(Trailer);
    fixture.componentRef.setInput('video', 'abc');
    fixture.componentRef.setInput('title', 'Una película');
    fixture.componentRef.setInput('poster', 'parky.svg');
    await fixture.whenStable();
    const page = fixture.nativeElement as HTMLElement;
    expect(page.querySelector('iframe')).toBeNull();

    page.querySelector('button')!.click();
    await fixture.whenStable();
    expect(page.querySelector('iframe')!.src).toContain('youtube-nocookie.com/embed/abc');
    expect(page.querySelector('iframe')!.title).toBe('Tráiler de Una película');
  });
});
