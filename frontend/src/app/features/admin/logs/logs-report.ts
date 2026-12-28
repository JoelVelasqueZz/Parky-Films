import { jsPDF } from 'jspdf';

import { formatLogDate, formatMoney } from './log-format';
import { ActivityLog, OrderLog, SystemStats, UserLog } from './log-api';
import { today } from '../../../shared/dates';
import { addLogo } from '../../../shared/pdf-logo';

export interface LogsReport {
  stats: SystemStats | null;
  activity: ActivityLog[];
  orders: OrderLog[];
  users: UserLog[];
}

/** Descarga un PDF con las cifras del sistema y los registros ya consultados */
export function saveLogsReport({ stats, activity, orders, users }: LogsReport): void {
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
  doc.text('REPORTE DE LOGS DEL SISTEMA', pageWidth / 2, yPosition, { align: 'center' });

  yPosition += 10;
  doc.setFontSize(16);
  doc.text('ParkyFilms - Sistema de Gestión de Cine', pageWidth / 2, yPosition, { align: 'center' });

  yPosition += 15;
  doc.setFontSize(12);
  doc.setFont('helvetica', 'normal');
  doc.text(`Fecha: ${fechaReporte} | Hora: ${horaReporte}`, pageWidth / 2, yPosition, { align: 'center' });

  // Línea separadora
  yPosition += 10;
  doc.line(margin, yPosition, pageWidth - margin, yPosition);
  yPosition += 15;

  // =========================== ESTADÍSTICAS ===========================
  if (stats) {
    doc.setFontSize(14);
    doc.setFont('helvetica', 'bold');
    doc.text('ESTADISTICAS DEL SISTEMA', margin, yPosition);
    yPosition += 15;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(11);

    // Primera fila de estadísticas
    const col1 = margin;
    const col2 = pageWidth / 3;
    const col3 = (pageWidth / 3) * 2;

    doc.text(`Usuarios Activos: ${stats.usuariosActivos}`, col1, yPosition);
    doc.text(`Ordenes Hoy: ${stats.ordenesHoy}`, col2, yPosition);
    doc.text(`Pendientes: ${stats.ordenesPendientes}`, col3, yPosition);
    yPosition += 12;

    doc.text(`Ingresos Hoy: ${formatMoney(stats.ingresosHoy)}`, col1, yPosition);
    doc.text(`Peliculas: ${stats.peliculasActivas}`, col2, yPosition);
    doc.text(`Funciones: ${stats.funcionesActivas}`, col3, yPosition);
    yPosition += 20;
  }

  // =========================== ACTIVIDAD RECIENTE ===========================
  if (activity.length > 0) {
    // Verificar si necesitamos nueva página
    if (yPosition > 200) {
      doc.addPage();
      yPosition = 20;
    }

    doc.setFontSize(14);
    doc.setFont('helvetica', 'bold');
    doc.text(`ACTIVIDAD RECIENTE (${activity.length} eventos)`, margin, yPosition);
    yPosition += 15;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);

    // Encabezados de tabla
    doc.setFont('helvetica', 'bold');
    doc.text('Tipo', margin, yPosition);
    doc.text('Descripcion', margin + 30, yPosition);
    doc.text('Fecha', margin + 120, yPosition);
    yPosition += 8;

    // Línea bajo encabezados
    doc.line(margin, yPosition - 3, pageWidth - margin, yPosition - 3);

    doc.setFont('helvetica', 'normal');

    // Mostrar primeros 8 elementos de actividad
    activity.slice(0, 8).forEach((actividad) => {
      if (yPosition > 250) {
        doc.addPage();
        yPosition = 20;
      }

      const tipoTexto = actividad.tipo.replace('_', ' ').toUpperCase();
      const descripcionCorta =
        actividad.descripcion.length > 50 ? actividad.descripcion.substring(0, 47) + '...' : actividad.descripcion;
      const fechaFormateada = formatLogDate(actividad.fecha);

      doc.text(tipoTexto, margin, yPosition);
      doc.text(descripcionCorta, margin + 30, yPosition);
      doc.text(fechaFormateada, margin + 120, yPosition);
      yPosition += 8;
    });

    yPosition += 10;
  }

  // =========================== ÓRDENES RECIENTES ===========================
  if (orders.length > 0) {
    // Verificar si necesitamos nueva página
    if (yPosition > 180) {
      doc.addPage();
      yPosition = 20;
    }

    doc.setFontSize(14);
    doc.setFont('helvetica', 'bold');
    doc.text(`ORDENES RECIENTES (${orders.length} ordenes)`, margin, yPosition);
    yPosition += 15;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);

    // Encabezados
    doc.setFont('helvetica', 'bold');
    doc.text('ID', margin, yPosition);
    doc.text('Cliente', margin + 35, yPosition);
    doc.text('Total', margin + 85, yPosition);
    doc.text('Estado', margin + 110, yPosition);
    doc.text('Fecha', margin + 140, yPosition);
    yPosition += 8;

    doc.line(margin, yPosition - 3, pageWidth - margin, yPosition - 3);
    doc.setFont('helvetica', 'normal');

    // Mostrar primeras 8 órdenes
    orders.slice(0, 8).forEach((orden) => {
      if (yPosition > 250) {
        doc.addPage();
        yPosition = 20;
      }

      const idCorto = orden.id.substring(0, 8) + '...';
      const clienteCorto =
        orden.nombreCliente.length > 20 ? orden.nombreCliente.substring(0, 17) + '...' : orden.nombreCliente;

      doc.text(idCorto, margin, yPosition);
      doc.text(clienteCorto, margin + 35, yPosition);
      doc.text(formatMoney(orden.total), margin + 85, yPosition);
      doc.text(orden.estado, margin + 110, yPosition);
      doc.text(formatLogDate(orden.fechaCreacion), margin + 140, yPosition);
      yPosition += 8;
    });

    yPosition += 10;
  }

  // =========================== USUARIOS RECIENTES ===========================
  if (users.length > 0) {
    // Verificar si necesitamos nueva página
    if (yPosition > 180) {
      doc.addPage();
      yPosition = 20;
    }

    doc.setFontSize(14);
    doc.setFont('helvetica', 'bold');
    doc.text(`USUARIOS RECIENTES (${users.length} usuarios)`, margin, yPosition);
    yPosition += 15;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);

    // Encabezados
    doc.setFont('helvetica', 'bold');
    doc.text('ID', margin, yPosition);
    doc.text('Nombre', margin + 20, yPosition);
    doc.text('Email', margin + 60, yPosition);
    doc.text('Rol', margin + 110, yPosition);
    doc.text('Fecha Registro', margin + 130, yPosition);
    yPosition += 8;

    doc.line(margin, yPosition - 3, pageWidth - margin, yPosition - 3);
    doc.setFont('helvetica', 'normal');

    // Mostrar primeros 8 usuarios
    users.slice(0, 8).forEach((usuario) => {
      if (yPosition > 250) {
        doc.addPage();
        yPosition = 20;
      }

      const nombreCorto = usuario.nombre.length > 15 ? usuario.nombre.substring(0, 12) + '...' : usuario.nombre;
      const emailCorto = usuario.email.length > 25 ? usuario.email.substring(0, 22) + '...' : usuario.email;

      doc.text(usuario.id.toString(), margin, yPosition);
      doc.text(nombreCorto, margin + 20, yPosition);
      doc.text(emailCorto, margin + 60, yPosition);
      doc.text(usuario.role, margin + 110, yPosition);
      doc.text(formatLogDate(usuario.fechaRegistro), margin + 130, yPosition);
      yPosition += 8;
    });
  }

  // =========================== FOOTER ===========================
  const totalPages = doc.getNumberOfPages();

  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setFontSize(8);
    doc.setFont('helvetica', 'normal');

    // Footer en cada página
    const footerY = doc.internal.pageSize.height - 10;
    doc.text(`Pagina ${i} de ${totalPages}`, pageWidth / 2, footerY, { align: 'center' });
    doc.text(`Generado por ParkyFilms - ${fechaReporte}`, pageWidth / 2, footerY - 5, { align: 'center' });
  }

  // =========================== GUARDAR PDF ===========================
  const fileName = `reporte-logs-parkyfilms-${today()}.pdf`;
  doc.save(fileName);
}
