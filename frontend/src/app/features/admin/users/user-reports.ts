import autoTable from 'jspdf-autotable';

import { User } from '../../../core/auth/auth-session';
import { addHeading, createReport, ReportTheme, saveListReport, saveReport, shorten } from '../../../shared/pdf-report';

/** Cuántas favoritas e historial tiene cada usuario, por su id */
export type UserActivity = Record<number, { favorites: number; history: number }>;

const THEME: ReportTheme = {
  color: [41, 128, 185],
  ink: [255, 255, 255],
  tableColor: [52, 152, 219],
  section: 'Gestión de Usuarios',
  footer: 'Gestión de Usuarios'
};

export function userTotals(users: User[]) {
  const monthAgo = new Date();
  monthAgo.setDate(monthAgo.getDate() - 30);

  return {
    total: users.length,
    active: users.filter((user) => user.isActive).length,
    admins: users.filter((user) => user.role === 'admin' && user.isActive).length,
    recent: users.filter((user) => new Date(user.fechaRegistro ?? '') >= monthAgo).length
  };
}

export function formatRegistration(date: string): string {
  return new Date(date).toLocaleDateString('es-ES', { year: 'numeric', month: 'short', day: 'numeric' });
}

export function exportUserList(users: User[], activity: UserActivity, filters: string[], author: string): void {
  saveListReport({
    theme: THEME,
    title: 'EXPORTACIÓN DE USUARIOS',
    subtitle: `Lista filtrada de usuarios del sistema - ${users.length} usuarios`,
    author,
    filters,
    columns: [
      { title: '#', width: 15, centered: true },
      { title: 'Nombre', width: 30 },
      { title: 'Email', width: 45 },
      { title: 'Rol', width: 20, centered: true },
      { title: 'Estado', width: 20, centered: true },
      { title: 'Registro', width: 25, centered: true },
      { title: 'Favoritas', width: 18, centered: true },
      { title: 'Vistas', width: 18, centered: true }
    ],
    rows: users.map((user, index) => [
      String(index + 1),
      user.nombre,
      shorten(user.email, 30),
      user.role === 'admin' ? 'Admin' : 'Cliente',
      user.isActive ? 'Activo' : 'Inactivo',
      formatRegistration(user.fechaRegistro ?? ''),
      String(activity[user.id]?.favorites ?? 0),
      String(activity[user.id]?.history ?? 0)
    ]),
    fileName: 'usuarios-export'
  });
}

export function saveUsersSummary(users: User[], activity: UserActivity, author: string): void {
  const { total, active, admins, recent } = userTotals(users);
  const share = (count: number) => `${count} (${Math.round((count / total) * 100)}%)`;
  const average = (field: 'favorites' | 'history') => {
    if (total === 0) return '0';
    const sum = users.reduce((count, user) => count + (activity[user.id]?.[field] ?? 0), 0);
    return String(Math.round((sum / total) * 10) / 10);
  };

  const doc = createReport(
    THEME,
    'REPORTE COMPLETO DE USUARIOS',
    'Análisis detallado de la base de usuarios del sistema',
    author
  );

  autoTable(doc, {
    body: [
      ['Total de Usuarios', String(total)],
      ['Usuarios Activos', share(active)],
      ['Usuarios Inactivos', share(total - active)],
      ['Administradores', share(admins)],
      ['Clientes', share(total - admins)],
      ['Nuevos Usuarios (30d)', String(recent)],
      ['Promedio Favoritas', average('favorites')],
      ['Promedio Historial', average('history')]
    ],
    startY: addHeading(doc, 'RESUMEN EJECUTIVO', 14, 110),
    theme: 'plain',
    styles: { fontSize: 11, cellPadding: { top: 5, right: 10, bottom: 5, left: 10 } },
    columnStyles: {
      0: { fontStyle: 'bold', cellWidth: 100, fillColor: [248, 249, 250] },
      1: { cellWidth: 70, halign: 'center', fillColor: [255, 255, 255] }
    }
  });

  saveReport(doc, THEME, 'reporte-usuarios-completo');
}
