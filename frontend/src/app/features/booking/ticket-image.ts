import { downloadFile } from '../../shared/download';

export interface TicketImage {
  titulo: string;
  /** «Mié. 30 dic · 14:50» */
  cuando: string;
  sala: string;
  asientos: string[];
  codigo: string;
  qr: string;
}

const WIDTH = 720;
const HEIGHT = 1120;
const CUT = 860;

/** Parte un texto en las líneas que quepan; lo que pase de `max` se corta con puntos suspensivos */
export function wrap(text: string, max: number, fits: (line: string) => boolean): string[] {
  const lines: string[] = [];
  for (const word of text.split(' ')) {
    const last = lines.at(-1);
    if (last !== undefined && fits(`${last} ${word}`)) lines[lines.length - 1] = `${last} ${word}`;
    else lines.push(word);
  }
  return lines.length <= max ? lines : [...lines.slice(0, max - 1), `${lines[max - 1]}…`];
}

/** Guarda la entrada como imagen, para mostrarla en el cine aunque no haya conexión */
export async function downloadTicket(ticket: TicketImage): Promise<void> {
  const qr = new Image();
  qr.src = ticket.qr;
  await qr.decode();

  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const draw = canvas.getContext('2d')!;
  const write = (text: string, y: number, font: string, color: string) => {
    draw.font = `${font} 'Archivo Variable', 'Segoe UI', sans-serif`;
    draw.fillStyle = color;
    draw.fillText(text, WIDTH / 2, y, WIDTH - 80);
  };

  draw.fillStyle = '#10261d';
  draw.fillRect(0, 0, WIDTH, HEIGHT);
  draw.textAlign = 'center';

  write('Parky Films', 70, '700 30px', '#ffd23f');
  draw.font = `700 44px 'Archivo Variable', 'Segoe UI', sans-serif`;
  const title = wrap(ticket.titulo, 2, (line) => draw.measureText(line).width <= WIDTH - 100);
  title.forEach((line, index) => write(line, (title.length > 1 ? 130 : 155) + index * 50, '700 44px', '#ffffff'));
  write(ticket.cuando, 245, '650 40px', '#ffffff');

  draw.fillStyle = '#ffffff';
  draw.beginPath();
  draw.roundRect(130, 280, 460, 460, 28);
  draw.fill();
  draw.imageSmoothingEnabled = false; // Los cuadros del QR quedan nítidos
  draw.drawImage(qr, 140, 290, 440, 440);
  write(ticket.codigo.split('').join(' '), 810, '700 38px', '#ffffff');

  draw.fillStyle = '#ffffff';
  for (const x of [0, WIDTH]) {
    draw.beginPath();
    draw.arc(x, CUT, 28, 0, Math.PI * 2);
    draw.fill();
  }
  draw.strokeStyle = 'rgba(255, 255, 255, 0.35)';
  draw.lineWidth = 3;
  draw.setLineDash([12, 10]);
  draw.beginPath();
  draw.moveTo(44, CUT);
  draw.lineTo(WIDTH - 44, CUT);
  draw.stroke();

  write(ticket.sala, 930, '500 32px', '#c9d6cf');
  write(ticket.asientos.join('  '), 995, '700 46px', '#ffd23f');
  write('Muestra este código en la entrada del cine', 1065, '500 26px', '#c9d6cf');

  const image = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!image) throw new Error('El navegador no pudo crear la imagen');
  downloadFile(image, `entrada-${ticket.codigo}.png`);
}
