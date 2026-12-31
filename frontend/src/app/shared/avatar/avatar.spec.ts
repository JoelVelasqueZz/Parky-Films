import { TestBed } from '@angular/core/testing';

import { Avatar } from './avatar';

describe('Avatar', () => {
  const render = async (name: string, avatar: string | null) => {
    const fixture = TestBed.createComponent(Avatar);
    fixture.componentRef.setInput('name', name);
    fixture.componentRef.setInput('avatar', avatar);
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  };

  it('sin foto muestra la inicial, siempre con el mismo color para el mismo nombre', async () => {
    const first = await render('Ana', null);
    const second = await render('Ana', null);
    expect(first.textContent!.trim()).toBe('A');
    expect(first.style.background).toBe(second.style.background);
  });

  it('usa el color elegido', async () => {
    expect((await render('Ana', '#8a3b12')).style.background).toContain('138, 59, 18');
  });

  it('muestra la foto de Google, pero no pide las antiguas de ui-avatars.com', async () => {
    const photo = 'https://lh3.googleusercontent.com/a/foto';
    expect((await render('Ana', photo)).querySelector('img')!.src).toBe(photo);
    expect((await render('Ana', 'https://ui-avatars.com/api/?name=Ana')).querySelector('img')).toBeNull();
  });
});
