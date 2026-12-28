import { jsPDF } from 'jspdf';
import autoTable, { Styles } from 'jspdf-autotable';
import { today } from './dates';
import { addLogo } from './pdf-logo';

/** Reportes en PDF del panel: misma cabecera y pie, con los colores de cada sección */

type Rgb = [number, number, number];

export interface ReportTheme {
  /** Banda superior y pie */
  color: Rgb;
  /** Texto sobre la banda */
  ink: Rgb;
  /** Cabecera de las tablas */
  tableColor: Rgb;
  /** Bajo el nombre del cine, en la banda */
  section: string;
  /** En el pie: «ParkyFilms - …» */
  footer: string;
}

export interface ReportColumn {
  title: string;
  width: number;
  centered?: boolean;
}

export interface ListReport {
  theme: ReportTheme;
  title: string;
  subtitle: string;
  author: string;
  /** Filtros activos en la pantalla, para dejarlos escritos */
  filters: string[];
  columns: ReportColumn[];
  rows: string[][];
  /** Sin fecha ni extensión */
  fileName: string;
}

/** Portada y tabla con las filas que se ven en pantalla */
export function saveListReport(report: ListReport): void {
  const { theme, filters, columns, rows } = report;
  const doc = createReport(theme, report.title, report.subtitle, report.author);
  let y = 110;

  if (filters.length > 0) {
    y = addHeading(doc, 'FILTROS APLICADOS', 12, y);
    doc.setFontSize(10);
    doc.setTextColor(100, 100, 100);
    for (const filter of filters) {
      doc.text(`• ${filter}`, 25, y);
      y += 8;
    }
    y += 10;
  }

  const columnStyles: Record<number, Partial<Styles>> = {};
  columns.forEach(({ width, centered }, index) => {
    columnStyles[index] = centered ? { cellWidth: width, halign: 'center' } : { cellWidth: width };
  });

  autoTable(doc, {
    head: [columns.map((column) => column.title)],
    body: rows,
    startY: y,
    theme: 'striped',
    headStyles: { fillColor: theme.tableColor, textColor: theme.ink, fontSize: 10, fontStyle: 'bold' },
    styles: { fontSize: 8, cellPadding: { top: 3, right: 4, bottom: 3, left: 4 } },
    columnStyles,
    alternateRowStyles: { fillColor: [248, 249, 250] }
  });

  saveReport(doc, theme, report.fileName);
}

export function createReport(theme: ReportTheme, title: string, subtitle: string, author: string): jsPDF {
  const doc = new jsPDF();

  doc.setFillColor(...theme.color);
  doc.rect(0, 0, 210, 45, 'F');
  doc.setFontSize(24);
  doc.setTextColor(...theme.ink);
  addLogo(doc, 20, 10, 25);
  doc.text('Parky Films', 52, 23);
  doc.setFontSize(12);
  doc.text(theme.section, 52, 32);

  doc.setFontSize(18);
  doc.setTextColor(0, 0, 0);
  doc.text(title, 20, 60);
  doc.setFontSize(12);
  doc.setTextColor(100, 100, 100);
  doc.text(subtitle, 20, 72);

  doc.setFontSize(10);
  doc.setTextColor(150, 150, 150);
  doc.text(`Generado el: ${new Date().toLocaleString('es-ES')}`, 20, 85);
  doc.text(`Por: ${author}`, 20, 95);

  doc.setDrawColor(200, 200, 200);
  doc.setLineWidth(0.5);
  doc.line(20, 100, 190, 100);
  return doc;
}

/** Franja gris con un título. Devuelve la altura donde sigue el contenido */
export function addHeading(doc: jsPDF, text: string, fontSize: number, y: number): number {
  doc.setFillColor(240, 240, 240);
  doc.rect(20, y - 5, 170, 15, 'F');
  doc.setFontSize(fontSize);
  doc.setTextColor(52, 73, 94);
  doc.text(text, 25, y + 5);
  return y + 20;
}

/** Pone el pie en todas las páginas y descarga el archivo */
export function saveReport(doc: jsPDF, theme: ReportTheme, fileName: string): void {
  const pages = doc.getNumberOfPages();

  for (let page = 1; page <= pages; page++) {
    doc.setPage(page);
    doc.setDrawColor(...theme.color);
    doc.setLineWidth(1);
    doc.line(20, 275, 190, 275);

    doc.setFontSize(8);
    doc.setTextColor(100, 100, 100);
    doc.text(`ParkyFilms - ${theme.footer}`, 20, 282);
    doc.text('Documento Confidencial - Solo uso interno', 20, 287);

    doc.setTextColor(...theme.color);
    doc.text(`Página ${page} de ${pages}`, 150, 282);
    doc.text(`Hora: ${new Date().toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })}`, 150, 287);
  }

  doc.save(`${fileName}-${today()}.pdf`);
}

/** Acorta un texto largo para que quepa en su columna */
export function shorten(text: string, length: number): string {
  return text.length > length ? text.substring(0, length) + '...' : text;
}
