import { downloadTicket, wrap } from './ticket-image';

const QR =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

describe('Descargar la entrada', () => {
  it('parte el título en líneas y corta lo que sobra', () => {
    const fits = (line: string) => line.length <= 10;
    expect(wrap('Akira', 2, fits)).toEqual(['Akira']);
    expect(wrap('El viaje de Chihiro', 2, fits)).toEqual(['El viaje', 'de Chihiro']);
    expect(wrap('El viaje de Chihiro y sus amigos', 2, fits)).toEqual(['El viaje', 'de Chihiro…']);
  });

  it('guarda un PNG con el código en el nombre', async () => {
    let name = '';
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      name = this.download;
    });
    const create = vi.spyOn(URL, 'createObjectURL');
    await downloadTicket({
      titulo: 'Akira',
      cuando: 'Mié. 30 dic · 14:50',
      sala: 'Sala 4',
      asientos: ['E5', 'E6'],
      codigo: 'ABCDEFGH23',
      qr: QR
    });
    expect(name).toBe('entrada-ABCDEFGH23.png');
    const image = create.mock.calls[0][0] as Blob;
    expect(image.type).toBe('image/png');
    expect(image.size).toBeGreaterThan(5000);
    click.mockRestore();
    create.mockRestore();
  });
});
