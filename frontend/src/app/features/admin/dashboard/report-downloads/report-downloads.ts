import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';

import { AuthSession } from '../../../../core/auth/auth-session';
import { downloadFile } from '../../../../shared/download';
import { Toaster } from '../../../../shared/toast/toaster';
import { AdminApi, ReportKind } from '../../admin-api';

interface Report {
  kind: ReportKind;
  label: string;
  name: string;
  announcement: string;
}

/** Botones que descargan los reportes en PDF que genera el servidor */
@Component({
  selector: 'app-report-downloads',
  templateUrl: './report-downloads.html',
  styleUrls: ['./report-downloads.css'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ReportDownloads {
  private readonly api = inject(AdminApi);
  private readonly session = inject(AuthSession);
  private readonly toaster = inject(Toaster);
  private readonly router = inject(Router);

  protected readonly generating = signal(false);

  protected readonly reports: Report[] = [
    { kind: 'ventas', label: 'Ventas', name: 'Reporte de Ventas', announcement: 'de ventas' },
    { kind: 'bar', label: 'Bar', name: 'Reporte del Bar', announcement: 'del bar' },
    { kind: 'usuarios', label: 'Usuarios', name: 'Reporte de Usuarios', announcement: 'de usuarios' },
    { kind: 'peliculas', label: 'Películas', name: 'Reporte de Películas', announcement: 'de películas' },
    { kind: 'combinado', label: 'Ventas y bar', name: 'Reporte Combinado', announcement: 'combinado' }
  ];
  protected readonly executive: Report = {
    kind: 'ejecutivo',
    label: 'Reporte ejecutivo',
    name: 'Reporte Ejecutivo',
    announcement: 'ejecutivo'
  };

  protected download({ kind, name, announcement }: Report): void {
    this.generating.set(true);
    this.toaster.showInfo(`Generando reporte ${announcement} en PDF...`);

    if (!this.session.getToken()) {
      this.generating.set(false);
      this.toaster.showError('No hay token de autenticación');
      return;
    }

    this.api.getReport(kind).subscribe({
      next: (file) => {
        downloadFile(
          new Blob([file], { type: 'application/pdf' }),
          `${kind}-${new Date().toISOString().split('T')[0]}.pdf`
        );
        this.generating.set(false);
        this.toaster.showSuccess(`${name} descargado exitosamente`);
      },
      error: (error: HttpErrorResponse) => {
        console.error(`Error descargando ${name}:`, error);
        this.generating.set(false);

        if (error.status === 401) {
          this.toaster.showError('No tienes permisos para generar reportes');
          this.router.navigate(['/login']);
        } else if (error.status === 0) {
          this.toaster.showError('Backend no disponible. Verifica que esté ejecutándose.');
        } else {
          this.toaster.showError(`Error al generar ${name}`);
        }
      }
    });
  }
}
