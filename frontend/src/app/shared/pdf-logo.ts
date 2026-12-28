import { jsPDF } from 'jspdf';

// Se carga con el panel: cuando alguien pide un PDF, ya está lista
const logo = new Image();
logo.src = 'apple-touch-icon.png';

/** Si la imagen no llegó a cargar, el informe sale sin logo */
export function addLogo(doc: jsPDF, x: number, y: number, size: number): void {
  if (logo.complete && logo.naturalWidth > 0) doc.addImage(logo, 'PNG', x, y, size, size);
}
