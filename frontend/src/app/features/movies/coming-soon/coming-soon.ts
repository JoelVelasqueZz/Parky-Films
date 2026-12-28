import { Component, OnInit, ChangeDetectionStrategy, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { MovieApi, ComingSoonMovie } from '../movie-api';
import { AuthSession } from '../../../core/auth/auth-session';
import { daysUntil, dateOnly } from '../../../shared/dates';
import { PosterTint } from '../../../shared/poster-tint';
import { PosterTransition, ImageFallback } from '../../../shared/poster';

@Component({
  selector: 'app-coming-soon',
  templateUrl: './coming-soon.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrls: ['./coming-soon.css'],
  imports: [PosterTint, PosterTransition, ImageFallback, RouterLink]
})
export class ComingSoon implements OnInit {
  private movieService = inject(MovieApi);
  private router = inject(Router);
  authService = inject(AuthSession);

  estrenos: ComingSoonMovie[] = [];
  proximo: ComingSoonMovie | null = null;
  estrenosPorMes: Record<string, ComingSoonMovie[]> = {};
  mesesOrdenados: string[] = [];

  ngOnInit(): void {
    this.cargarEstrenos();
  }

  cargarEstrenos(): void {
    //  USAR MÉTODO HÍBRIDO API + FALLBACK LOCAL
    this.movieService.getProximosEstrenosHybrid().subscribe(
      (estrenos) => {
        this.estrenos = estrenos;
        this.organizarPorMes();
      },
      (error) => {
        console.error('Error cargando estrenos:', error);
        // Fallback a datos locales si falla
        this.estrenos = this.movieService.getProximosEstrenos();
        this.organizarPorMes();
      }
    );
  }

  organizarPorMes(): void {
    this.estrenosPorMes = {};
    this.estrenos = [...this.estrenos].sort((a, b) => a.fechaEstreno.localeCompare(b.fechaEstreno));

    // El más cercano se destaca arriba; los demás van por mes
    this.proximo = this.estrenos.find((e) => this.getDiasRestantes(e.fechaEstreno) >= 0) ?? null;

    this.estrenos
      .filter((e) => e !== this.proximo)
      .forEach((estreno) => {
        const mes = dateOnly(estreno.fechaEstreno).toLocaleDateString('es-ES', { month: 'long', year: 'numeric' });
        const mesCapitalizado = mes.charAt(0).toUpperCase() + mes.slice(1);

        if (!this.estrenosPorMes[mesCapitalizado]) {
          this.estrenosPorMes[mesCapitalizado] = [];
        }

        this.estrenosPorMes[mesCapitalizado].push(estreno);
      });

    // Ordenar los meses cronológicamente
    this.mesesOrdenados = Object.keys(this.estrenosPorMes).sort((a, b) => {
      const fechaA = dateOnly(this.estrenosPorMes[a][0].fechaEstreno);
      const fechaB = dateOnly(this.estrenosPorMes[b][0].fechaEstreno);
      return fechaA.getTime() - fechaB.getTime();
    });
  }

  irAAdminComingSoon(): void {
    if (!this.authService.isAdmin()) {
      return;
    }
    this.router.navigate(['/admin/coming-soon']);
  }
  verDetalles(estreno: ComingSoonMovie): void {
    // Navegar usando id o idx para compatibilidad
    const estrenoId = estreno.id || estreno.idx;
    this.router.navigate(['/coming-soon', estrenoId]);
  }

  formatearFecha(fecha: string): string {
    return dateOnly(fecha).toLocaleDateString('es-ES', {
      weekday: 'long',
      day: 'numeric',
      month: 'long'
    });
  }

  diaDelMes(fecha: string): number {
    return dateOnly(fecha).getDate();
  }

  diaSemana(fecha: string): string {
    return dateOnly(fecha).toLocaleDateString('es-ES', { weekday: 'short' }).replace('.', '');
  }

  /** «Enero 2027» en dos partes: el año solo se repite cuando cambia. */
  partesMes(mes: string): { nombre: string; anio: string } {
    const [nombre, , anio] = mes.split(' ');
    return { nombre, anio: anio ?? '' };
  }

  cuentaAtras(fecha: string): string {
    const dias = this.getDiasRestantes(fecha);
    return dias <= 0 ? 'Se estrena hoy' : dias === 1 ? 'Se estrena mañana' : `Faltan ${dias} días`;
  }

  getDiasRestantes(fecha: string): number {
    return daysUntil(fecha);
  }
}
