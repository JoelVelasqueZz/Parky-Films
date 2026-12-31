import { HttpTestingController } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { appTestingModule } from '../../../../testing/test-providers';
import { Comment } from '../comment-api';
import { CommentItem } from './comment-item';

const reply = (id: number) => ({
  id,
  comentarioId: 1,
  usuarioId: 2,
  usuarioNombre: 'Ana',
  contenido: `Respuesta ${id}`,
  fechaCreacion: '2026-01-01T10:00:00Z'
});

describe('CommentItem', () => {
  let fixture: ComponentFixture<CommentItem>;
  let http: HttpTestingController;
  const page = () => fixture.nativeElement as HTMLElement;
  const button = (text: string) =>
    [...page().querySelectorAll('button')].find((item) => item.textContent!.includes(text));
  const shown = () => page().querySelectorAll('.respuesta').length;

  beforeEach(async () => {
    TestBed.configureTestingModule(appTestingModule);
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(CommentItem);
    fixture.componentRef.setInput('comment', {
      id: 1,
      titulo: 'Título',
      contenido: 'Contenido',
      fechaCreacion: '2026-01-01T10:00:00Z',
      fechaActualizacion: '2026-01-01T10:00:00Z',
      totalReplies: 12
    } as Comment);
    await fixture.whenStable();
  });

  it('enseña las diez primeras respuestas y después las que faltan, sin repetir', async () => {
    button('Ver respuestas')!.click();
    http
      .expectOne((req) => req.url.endsWith('/comments/1/replies') && req.params.get('page') === '1')
      .flush({ data: Array.from({ length: 10 }, (_, i) => reply(i + 1)) });
    await fixture.whenStable();
    expect(shown()).toBe(10);

    button('Ver más respuestas (2)')!.click();
    http.expectOne((req) => req.params.get('page') === '2').flush({ data: [reply(10), reply(11), reply(12)] });
    await fixture.whenStable();
    expect(shown()).toBe(12);
    expect(button('Ver más respuestas')).toBeUndefined();
  });
});
