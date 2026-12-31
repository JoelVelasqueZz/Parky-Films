import { Routes } from '@angular/router';

export const adminRoutes: Routes = [
  {
    path: '',
    loadComponent: () => import('./layout/admin-layout').then((m) => m.AdminLayout),
    children: [
      { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
      {
        path: 'dashboard',
        title: 'Resumen',
        data: { section: 'Resumen' },
        loadComponent: () => import('./dashboard/admin-dashboard').then((m) => m.AdminDashboard)
      },
      {
        path: 'movies',
        title: 'Gestión de Películas',
        data: { section: 'Gestión de Películas' },
        loadComponent: () => import('./movies/admin-movies').then((m) => m.AdminMovies)
      },
      {
        path: 'coming-soon',
        title: 'Gestión de Próximos Estrenos',
        data: { section: 'Gestión de Próximos Estrenos' },
        loadComponent: () => import('./coming-soon/admin-coming-soon').then((m) => m.AdminComingSoon)
      },
      {
        path: 'functions',
        title: 'Gestión de Funciones',
        data: { section: 'Gestión de Funciones' },
        loadComponent: () => import('./showtimes/admin-showtimes').then((m) => m.AdminShowtimes)
      },
      {
        path: 'users',
        title: 'Gestión de Usuarios',
        data: { section: 'Gestión de Usuarios' },
        loadComponent: () => import('./users/admin-users').then((m) => m.AdminUsers)
      },
      {
        path: 'bar',
        title: 'Gestión del Bar',
        data: { section: 'Gestión del Bar' },
        loadComponent: () => import('./bar/admin-bar').then((m) => m.AdminBar)
      },
      {
        path: 'rewards',
        title: 'Gestión de Recompensas',
        data: { section: 'Gestión de Recompensas' },
        loadComponent: () => import('./rewards/admin-rewards').then((m) => m.AdminRewards)
      },
      {
        path: 'reviews',
        title: 'Reseñas y sugerencias',
        data: { section: 'Reseñas y sugerencias' },
        loadComponent: () => import('./reviews/admin-reviews').then((m) => m.AdminReviews)
      },
      {
        path: 'support',
        title: 'Soporte',
        data: { section: 'Soporte' },
        loadComponent: () => import('./support/admin-support').then((m) => m.AdminSupport)
      },
      {
        path: 'config',
        title: 'Configuración',
        data: { section: 'Configuración' },
        loadComponent: () => import('./config/admin-config').then((m) => m.AdminConfig)
      },
      {
        path: 'logs',
        title: 'Logs del Sistema',
        data: { section: 'Logs del Sistema' },
        loadComponent: () => import('./logs/admin-logs').then((m) => m.AdminLogs)
      }
    ]
  }
];
