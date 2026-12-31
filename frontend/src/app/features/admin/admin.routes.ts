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
        title: 'Películas',
        data: { section: 'Películas' },
        loadComponent: () => import('./movies/admin-movies').then((m) => m.AdminMovies)
      },
      {
        path: 'coming-soon',
        title: 'Estrenos',
        data: { section: 'Estrenos' },
        loadComponent: () => import('./coming-soon/admin-coming-soon').then((m) => m.AdminComingSoon)
      },
      {
        path: 'functions',
        title: 'Funciones',
        data: { section: 'Funciones' },
        loadComponent: () => import('./showtimes/admin-showtimes').then((m) => m.AdminShowtimes)
      },
      {
        path: 'promotions',
        title: 'Promociones',
        data: { section: 'Promociones' },
        loadComponent: () => import('./promotions/admin-promotions').then((m) => m.AdminPromotions)
      },
      {
        path: 'users',
        title: 'Usuarios',
        data: { section: 'Usuarios' },
        loadComponent: () => import('./users/admin-users').then((m) => m.AdminUsers)
      },
      {
        path: 'bar',
        title: 'Bar',
        data: { section: 'Bar' },
        loadComponent: () => import('./bar/admin-bar').then((m) => m.AdminBar)
      },
      {
        path: 'rewards',
        title: 'Recompensas',
        data: { section: 'Recompensas' },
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
        title: 'Registros',
        data: { section: 'Registros' },
        loadComponent: () => import('./logs/admin-logs').then((m) => m.AdminLogs)
      }
    ]
  }
];
