import { Component,OnInit,OnDestroy,ChangeDetectionStrategy } from '@angular/core';
import { Router, NavigationEnd, RouterLinkActive, RouterLink, RouterOutlet } from '@angular/router';
import { AuthService } from '../../../services/auth.service';
import { MovieService } from '../../../services/movie.service';
import { ToastService } from '../../../services/toast.service';
import { BarService } from '../../../services/bar.service';
import { UserService } from '../../../services/user.service';
import { RewardsService } from '../../../services/rewards.service';
import { Observable,Subscription } from 'rxjs';
import { filter,map } from 'rxjs/operators';
import { FunctionService } from '../../../services/function.service';

@Component({
    selector: 'app-admin-layout',
    templateUrl: './admin-layout.component.html',
    changeDetection: ChangeDetectionStrategy.Eager,
    styleUrls: ['./admin-layout.component.css'],
    imports: [RouterLinkActive, RouterLink, RouterOutlet]
})
export class AdminLayoutComponent implements OnInit, OnDestroy {
  currentSection: string = 'Dashboard';
  loading: boolean = false;
  refreshing: boolean = false;
  lastUpdate: string = '';
  
  //  PROPIEDADES PARA CACHE DE DATOS REALES
  private totalMovies: number = 0;
  private totalUsers: number = 0;
  private totalBarProducts: number = 0;
  private totalComingSoon: number = 0;
  private totalFunctions: number = 0;
  private totalRewards: number = 0;
  
  private routerSubscription: Subscription = new Subscription();

  constructor(
    public authService: AuthService,
    private router: Router,
    private movieService: MovieService,
    private toastService: ToastService,
    private barService: BarService,
    private userService: UserService,
    private rewardsService: RewardsService,
    private functionService: FunctionService
  ) {}

  ngOnInit(): void {
    if (!this.authService.isAdmin()) {
      this.toastService.showError('No tienes permisos para acceder al panel de administración');
      this.router.navigate(['/home']);
      return;
    }

    this.loadInitialData();

    this.routerSubscription = this.router.events.pipe(
      filter(event => event instanceof NavigationEnd)
    ).subscribe((event: NavigationEnd) => {
      this.updateCurrentSection(event.urlAfterRedirects);
    });

    this.updateCurrentSection(this.router.url);

    this.updateLastUpdate();
    
    setInterval(() => {
      this.updateLastUpdate();
    }, 60000);

  }

  // Totales del menú lateral
  private loadInitialData(): void {
    this.contar('películas', this.movieService.getPeliculas(), n => this.totalMovies = n);
    this.contar('próximos estrenos', this.movieService.getProximosEstrenosHybrid(), n => this.totalComingSoon = n);
    this.contar('productos del bar', this.barService.getProductosObservable(), n => this.totalBarProducts = n);
    this.contar('usuarios', this.userService.getAllUsers(), n => this.totalUsers = n);
    this.contar('recompensas', this.rewardsService.getAllRewards(), n => this.totalRewards = n);
    this.contar('funciones', this.functionService.getAllFunctions().pipe(
      map(funciones => funciones.filter(f => f.activo !== false))
    ), n => this.totalFunctions = n);
  }

  private contar(nombre: string, datos: Observable<unknown[]>, guardar: (total: number) => void): void {
    datos.subscribe({
      next: lista => guardar(lista.length),
      error: error => {
        console.error(`Error al cargar ${nombre}:`, error);
        guardar(0);
      }
    });
  }

  ngOnDestroy(): void {
    if (this.routerSubscription) {
      this.routerSubscription.unsubscribe();
    }
  }

  // ==================== MÉTODOS GETTER ====================

  getTotalMovies(): number {
    return this.totalMovies;
  }

  getTotalUsers(): number {
    return this.totalUsers;
  }

  getTotalBarProducts(): number {
    return this.totalBarProducts;
  }

  getTotalComingSoon(): number {
    return this.totalComingSoon;
  }

  getTotalFunctions(): number {
    return this.totalFunctions;
  }

  getTotalRewards(): number {
    return this.totalRewards;
  }

  // ==================== MÉTODO REFRESH ====================

  refreshData(): void {
  this.refreshing = true;
  
  // Recargar todos los datos reales
  this.loadInitialData();
  
  setTimeout(() => {
    this.refreshing = false;
    this.updateLastUpdate();
    this.toastService.showSuccess('Datos actualizados correctamente');

    // Recargar datos de la sección actual
    this.reloadCurrentSectionData();
  }, 1500);
}

  private updateCurrentSection(url: string): void {
    if (url.includes('/admin/dashboard')) {
      this.currentSection = 'Resumen';
    } else if (url.includes('/admin/movies')) {
      this.currentSection = 'Gestión de Películas';
    } else if (url.includes('/admin/coming-soon')) {
      this.currentSection = 'Gestión de Próximos Estrenos';
    } else if (url.includes('/admin/functions')) {
      this.currentSection = 'Gestión de Funciones';
    } else if (url.includes('/admin/bar')) {
      this.currentSection = 'Gestión del Bar';
    } else if (url.includes('/admin/rewards')) {
      this.currentSection = 'Gestión de Recompensas';
    } else if (url.includes('/admin/users')) {
      this.currentSection = 'Gestión de Usuarios';
    } else if (url.includes('/admin/reports')) {
      this.currentSection = 'Reportes';
    } else if (url.includes('/admin/config')) {
      this.currentSection = 'Configuración';
    } else if (url.includes('/admin/settings')) {
      this.currentSection = 'Configuración';
    } else if (url.includes('/admin/logs')) {
      this.currentSection = 'Logs del Sistema';
    } else {
      this.currentSection = 'Resumen';
    }
  }

  // ==================== MÉTODOS DE ACCIONES RÁPIDAS ====================

  quickAddComingSoon(): void {
    this.router.navigate(['/admin/coming-soon'], { 
      queryParams: { action: 'add' } 
    });
    
    this.toastService.showInfo('Redirigiendo a agregar próximo estreno...');
  }

  quickAddFuncion(): void {
    this.router.navigate(['/admin/functions'], { 
      queryParams: { action: 'add' } 
    });
    
    this.toastService.showInfo('⏰ Redirigiendo a agregar función...');
  }

  quickAddReward(): void {
    this.router.navigate(['/admin/rewards']).then(() => {
      this.toastService.showInfo('Redirigiendo a agregar recompensa...');
    });
  }

  quickAddMovie(): void {
    this.router.navigate(['/admin/movies'], { 
      queryParams: { action: 'add' } 
    });
    
    this.toastService.showInfo('Redirigiendo a agregar película...');
  }

  quickAddBarProduct(): void {
    this.router.navigate(['/admin/bar'], { 
      queryParams: { action: 'add' } 
    });
    
    this.toastService.showInfo('Redirigiendo a agregar producto del bar...');
  }

  private getSystemStatus(): any {
    return {
      peliculas: this.totalMovies,
      proximosEstrenos: this.totalComingSoon,
      funciones: this.totalFunctions,
      usuarios: this.totalUsers,
      productosBar: this.totalBarProducts,
      recompensas: this.totalRewards,
      ultimaActualizacion: this.lastUpdate
    };
  }

  viewSystemStatus(): void {
    const status = this.getSystemStatus();
    
    const mensaje = `🖥️ Estado del Sistema:\n\n` +
                   `• Películas: ${status.peliculas} registradas\n` +
                   `• Próximos Estrenos: ${status.proximosEstrenos} programados\n` +
                   `• Funciones: ${status.funciones} programadas\n` +
                   `• Usuarios: ${status.usuarios} activos\n` +
                   `• Productos del Bar: ${status.productosBar} registrados\n` +
                   `• Recompensas: ${status.recompensas} disponibles\n` +
                   `• Última actualización: ${this.lastUpdate}`;
    
    alert(mensaje);
  }

  // ==================== RESTO DE MÉTODOS (SIN CAMBIOS) ====================

  setCurrentSection(section: string): void {
    this.currentSection = section;
  }

  getCurrentDateTime(): string {
    return new Date().toLocaleString('es-ES', {
      weekday: 'short',
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  private updateLastUpdate(): void {
    this.lastUpdate = new Date().toLocaleTimeString('es-ES', {
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  private reloadCurrentSectionData(): void {
    window.dispatchEvent(new CustomEvent('adminDataRefresh', {
      detail: { section: this.currentSection }
    }));
  }

  logout(): void {
    const confirmar = confirm('¿Estás seguro de que quieres cerrar sesión?');
    
    if (confirmar) {
      this.authService.logout();
      this.toastService.showInfo('Sesión cerrada. ¡Hasta pronto!');
      this.router.navigate(['/home']);
    }
  }

}