import { Routes } from '@angular/router';

export const adminRoutes: Routes = [
  {
    path: '',
    loadComponent: () => import('./layout/admin-layout').then((m) => m.AdminLayout),
    children: [
      { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
      { path: 'dashboard', loadComponent: () => import('./dashboard/admin-dashboard').then((m) => m.AdminDashboard) },
      { path: 'movies', loadComponent: () => import('./movies/admin-movies').then((m) => m.AdminMovies) },
      {
        path: 'coming-soon',
        loadComponent: () => import('./coming-soon/admin-coming-soon').then((m) => m.AdminComingSoon)
      },
      { path: 'functions', loadComponent: () => import('./showtimes/admin-showtimes').then((m) => m.AdminShowtimes) },
      { path: 'users', loadComponent: () => import('./users/admin-users').then((m) => m.AdminUsers) },
      { path: 'bar', loadComponent: () => import('./bar/admin-bar').then((m) => m.AdminBar) },
      { path: 'rewards', loadComponent: () => import('./rewards/admin-rewards').then((m) => m.AdminRewards) },
      { path: 'config', loadComponent: () => import('./config/admin-config').then((m) => m.AdminConfig) },
      { path: 'logs', loadComponent: () => import('./logs/admin-logs').then((m) => m.AdminLogs) }
    ]
  }
];
