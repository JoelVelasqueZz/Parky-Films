import { jsPDF } from 'jspdf';

import { SETTING_META, SystemSetting } from './settings';
import { today } from '../../../shared/dates';
import { addLogo } from '../../../shared/pdf-logo';

const SETTING_TYPES: SystemSetting['tipo'][] = ['number', 'string', 'boolean', 'json'];

/** Descarga un PDF con todos los ajustes y resalta los que afectan lo que se cobra */
export function saveSettingsReport(settings: SystemSetting[]): void {
  const doc = new jsPDF();
  const fechaReporte = new Date().toLocaleDateString('es-ES');
  const horaReporte = new Date().toLocaleTimeString('es-ES');

  let yPosition = 20;
  const pageWidth = doc.internal.pageSize.width;
  const margin = 20;

  // =========================== HEADER ===========================
  // Título principal
  doc.setFontSize(20);
  doc.setFont('helvetica', 'bold');
  addLogo(doc, margin, 12, 18);
  doc.text('CONFIGURACION DEL SISTEMA', pageWidth / 2, yPosition, { align: 'center' });

  yPosition += 10;
  doc.setFontSize(16);
  doc.text('ParkyFilms - Sistema de Gestion de Cine', pageWidth / 2, yPosition, { align: 'center' });

  yPosition += 15;
  doc.setFontSize(12);
  doc.setFont('helvetica', 'normal');
  doc.text(`Fecha: ${fechaReporte} | Hora: ${horaReporte}`, pageWidth / 2, yPosition, { align: 'center' });

  // Línea separadora
  yPosition += 10;
  doc.line(margin, yPosition, pageWidth - margin, yPosition);
  yPosition += 15;

  // =========================== ESTADÍSTICAS ===========================
  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text('ESTADISTICAS DE CONFIGURACION', margin, yPosition);
  yPosition += 15;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);

  // Estadísticas en dos columnas
  const col1 = margin;
  const col2 = pageWidth / 2;

  doc.text(`Total Configuraciones: ${settings.length}`, col1, yPosition);
  doc.text(`Ultima Actualizacion: ${lastUpdate(settings)}`, col2, yPosition);
  yPosition += 12;

  // Estadísticas por tipo
  const tipos = SETTING_TYPES;
  tipos.forEach((tipo, index) => {
    const cantidad = settings.filter((setting) => setting.tipo === tipo).length;
    if (index % 2 === 0) {
      doc.text(`${tipo.toUpperCase()}: ${cantidad}`, col1, yPosition);
    } else {
      doc.text(`${tipo.toUpperCase()}: ${cantidad}`, col2, yPosition);
      yPosition += 10;
    }
  });

  yPosition += 15;

  // =========================== CONFIGURACIONES ===========================
  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text(`CONFIGURACIONES DETALLADAS (${settings.length})`, margin, yPosition);
  yPosition += 15;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);

  // Encabezados de tabla
  doc.setFont('helvetica', 'bold');
  doc.text('Clave', margin, yPosition);
  doc.text('Tipo', margin + 50, yPosition);
  doc.text('Valor', margin + 75, yPosition);
  doc.text('Descripcion', margin + 110, yPosition);
  yPosition += 8;

  // Línea bajo encabezados
  doc.line(margin, yPosition - 3, pageWidth - margin, yPosition - 3);
  doc.setFont('helvetica', 'normal');

  // Mostrar todas las configuraciones
  settings.forEach((config) => {
    // Verificar si necesitamos nueva página
    if (yPosition > 250) {
      doc.addPage();
      yPosition = 20;

      // Repetir encabezados en nueva página
      doc.setFont('helvetica', 'bold');
      doc.text('Clave', margin, yPosition);
      doc.text('Tipo', margin + 50, yPosition);
      doc.text('Valor', margin + 75, yPosition);
      doc.text('Descripcion', margin + 110, yPosition);
      yPosition += 8;
      doc.line(margin, yPosition - 3, pageWidth - margin, yPosition - 3);
      doc.setFont('helvetica', 'normal');
    }

    // Formatear datos para el PDF
    const claveCorta = config.clave.length > 20 ? config.clave.substring(0, 17) + '...' : config.clave;

    const valorFormateado = formatValue(config.valor, config.tipo);
    const valorCorto = valorFormateado.length > 15 ? valorFormateado.substring(0, 12) + '...' : valorFormateado;

    const descripcionCorta =
      config.descripcion.length > 35 ? config.descripcion.substring(0, 32) + '...' : config.descripcion;

    // Mostrar datos
    doc.text(claveCorta, margin, yPosition);
    doc.text(config.tipo, margin + 50, yPosition);
    doc.text(valorCorto, margin + 75, yPosition);
    doc.text(descripcionCorta, margin + 110, yPosition);

    // Marcar configuraciones críticas
    if (isCritical(config.clave)) {
      doc.setFontSize(8);
      doc.text('(CRITICA)', margin + 180, yPosition);
      doc.setFontSize(10);
    }

    yPosition += 8;
  });

  // =========================== CONFIGURACIONES CRÍTICAS ===========================
  yPosition += 15;

  // Verificar si necesitamos nueva página
  if (yPosition > 200) {
    doc.addPage();
    yPosition = 20;
  }

  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text('CONFIGURACIONES CRITICAS', margin, yPosition);
  yPosition += 15;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);

  const configsCriticas = settings.filter((config) => isCritical(config.clave));

  if (configsCriticas.length > 0) {
    configsCriticas.forEach((config) => {
      if (yPosition > 250) {
        doc.addPage();
        yPosition = 20;
      }

      doc.setFont('helvetica', 'bold');
      doc.text(`• ${config.clave}:`, margin, yPosition);
      doc.setFont('helvetica', 'normal');
      doc.text(`${formatValue(config.valor, config.tipo)}`, margin + 60, yPosition);
      yPosition += 8;

      doc.text(`  ${config.descripcion}`, margin + 5, yPosition);
      yPosition += 12;
    });
  } else {
    doc.text('No hay configuraciones criticas en el filtro actual.', margin, yPosition);
  }

  // =========================== INFORMACIÓN ADICIONAL ===========================
  yPosition += 15;

  if (yPosition > 220) {
    doc.addPage();
    yPosition = 20;
  }

  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.text('INFORMACION ADICIONAL', margin, yPosition);
  yPosition += 15;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);

  const infoTexto = [
    '• Las configuraciones criticas afectan directamente el funcionamiento del sistema.',
    '• Los cambios en precios e impuestos se reflejan inmediatamente en nuevas compras.',
    '• El estado del sistema controla si el sitio web esta disponible para usuarios.',
    '• Se recomienda hacer respaldos antes de modificar configuraciones criticas.'
  ];

  infoTexto.forEach((texto) => {
    if (yPosition > 250) {
      doc.addPage();
      yPosition = 20;
    }
    doc.text(texto, margin, yPosition);
    yPosition += 8;
  });

  // =========================== GUARDAR PDF ===========================
  const fileName = `configuracion-sistema-parkyfilms-${today()}.pdf`;
  doc.save(fileName);
}

const isCritical = (clave: string): boolean => !!SETTING_META[clave]?.critical;

function formatValue(value: string, type: SystemSetting['tipo']): string {
  if (type === 'number') {
    const number = parseFloat(value);
    return isNaN(number) ? value : number.toString();
  }
  if (type === 'boolean') return value.toLowerCase() === 'true' ? 'ACTIVO' : 'INACTIVO';
  return value;
}

function lastUpdate(settings: SystemSetting[]): string {
  const times = settings.map((setting) => new Date(setting.fechaActualizacion || '').getTime());
  return new Date(Math.max(...times)).toLocaleString('es-ES');
}
