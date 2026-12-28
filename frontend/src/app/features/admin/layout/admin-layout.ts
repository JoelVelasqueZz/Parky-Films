import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { Observable } from 'rxjs';
import { filter, map, startWith } from 'rxjs/operators';

import { AuthSession } from '../../../core/auth/auth-session';
import { Toaster } from '../../../shared/toast/toaster';
import { UserApi } from '../../account/user-api';
import { BarApi } from '../../bar/bar-api';
import { ShowtimeApi } from '../../booking/showtime-api';
import { ComingSoonApi } from '../../movies/coming-soon-api';
import { MovieApi } from '../../movies/movie-api';
import { RewardApi } from '../../rewards/reward-api';
import { AdminRefresh } from '../admin-refresh';

/** Acceso directo del menú «Crear» */
interface Shortcut {
  label: string;
  path: string;
  /** La sección abre su formulario de alta al recibir `action=add` */
  opensForm: boolean;
  message: string;
}

const NO_TOTALS = { movies: 0, comingSoon: 0, showtimes: 0, bar: 0, rewards: 0, users: 0 };

/** Marco del panel: menú lateral con los totales, barra superior y la sección abierta */
@Component({
  selector: 'app-admin-layout',
  templateUrl: './admin-layout.html',
  styleUrls: ['./admin-layout.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, RouterLinkActive, RouterOutlet]
})
export class AdminLayout {
  protected readonly session = inject(AuthSession);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly toaster = inject(Toaster);
  private readonly adminRefresh = inject(AdminRefresh);
  private readonly movieApi = inject(MovieApi);
  private readonly comingSoonApi = inject(ComingSoonApi);
  private readonly barApi = inject(BarApi);
  private readonly userApi = inject(UserApi);
  private readonly rewardApi = inject(RewardApi);
  private readonly showtimeApi = inject(ShowtimeApi);

  protected readonly totals = signal(NO_TOTALS);
  protected readonly refreshing = signal(false);
  private readonly now = signal(new Date());
  private readonly lastUpdate = signal(this.currentTime());

  protected readonly currentSection = toSignal(
    this.router.events.pipe(
      filter((event) => event instanceof NavigationEnd),
      startWith(null),
      map((): string => this.route.snapshot.firstChild?.data['section'] ?? 'Resumen')
    ),
    { requireSync: true }
  );

  protected readonly currentDateTime = computed(() =>
    this.now().toLocaleString('es-ES', {
      weekday: 'short',
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    })
  );

  protected readonly shortcuts: Shortcut[] = [
    { label: 'Película', path: 'movies', opensForm: true, message: 'Redirigiendo a agregar película...' },
    { label: 'Estreno', path: 'coming-soon', opensForm: true, message: 'Redirigiendo a agregar próximo estreno...' },
    { label: 'Función', path: 'functions', opensForm: true, message: '⏰ Redirigiendo a agregar función...' },
    { label: 'Producto del bar', path: 'bar', opensForm: true, message: 'Redirigiendo a agregar producto del bar...' },
    { label: 'Recompensa', path: 'rewards', opensForm: false, message: 'Redirigiendo a agregar recompensa...' }
  ];

  constructor() {
    this.loadTotals();
    const clock = setInterval(() => {
      this.now.set(new Date());
      this.lastUpdate.set(this.currentTime());
    }, 60000);
    inject(DestroyRef).onDestroy(() => clearInterval(clock));
  }

  private loadTotals(): void {
    this.count('movies', 'películas', this.movieApi.getAll());
    this.count('comingSoon', 'próximos estrenos', this.comingSoonApi.getAll());
    this.count('bar', 'productos del bar', this.barApi.getAll());
    this.count('users', 'usuarios', this.userApi.getAll());
    this.count('rewards', 'recompensas', this.rewardApi.getAllRewards());
    this.count(
      'showtimes',
      'funciones',
      this.showtimeApi.getAll().pipe(map((showtimes) => showtimes.filter((showtime) => showtime.activo !== false)))
    );
  }

  private count(key: keyof typeof NO_TOTALS, name: string, items: Observable<unknown[]>): void {
    const save = (total: number) => this.totals.update((totals) => ({ ...totals, [key]: total }));
    items.subscribe({
      next: (list) => save(list.length),
      error: (error) => {
        console.error(`Error al cargar ${name}:`, error);
        save(0);
      }
    });
  }

  protected refreshData(): void {
    this.refreshing.set(true);
    this.loadTotals();

    setTimeout(() => {
      this.refreshing.set(false);
      this.lastUpdate.set(this.currentTime());
      this.toaster.showSuccess('Datos actualizados correctamente');
      this.adminRefresh.request();
    }, 1500);
  }

  protected create({ path, opensForm, message }: Shortcut): void {
    this.router.navigate(['/admin', path], opensForm ? { queryParams: { action: 'add' } } : {});
    this.toaster.showInfo(message);
  }

  protected showSystemStatus(): void {
    const totals = this.totals();
    alert(
      `🖥️ Estado del Sistema:\n\n` +
        `• Películas: ${totals.movies} registradas\n` +
        `• Próximos Estrenos: ${totals.comingSoon} programados\n` +
        `• Funciones: ${totals.showtimes} programadas\n` +
        `• Usuarios: ${totals.users} activos\n` +
        `• Productos del Bar: ${totals.bar} registrados\n` +
        `• Recompensas: ${totals.rewards} disponibles\n` +
        `• Última actualización: ${this.lastUpdate()}`
    );
  }

  protected logout(): void {
    if (!confirm('¿Estás seguro de que quieres cerrar sesión?')) return;

    this.session.logout();
    this.toaster.showInfo('Sesión cerrada. ¡Hasta pronto!');
    this.router.navigate(['/home']);
  }

  private currentTime(): string {
    return new Date().toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
  }
}
