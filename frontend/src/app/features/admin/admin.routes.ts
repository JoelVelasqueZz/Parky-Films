import { Routes } from '@angular/router';

export const adminRoutes: Routes = [
  {
    path: '',
    loadComponent: () => import('./layout/admin-layout').then((m) => m.AdminLayoutComponent),
    children: [
      { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
      { path: 'dashboard', loadComponent: () => import('./dashboard/admin-dashboard').then((m) => m.AdminDashboardComponent) },
      { path: 'movies', loadComponent: () => import('./movies/admin-movies').then((m) => m.AdminMoviesComponent) },
      { path: 'coming-soon', loadComponent: () => import('./coming-soon/admin-coming-soon').then((m) => m.AdminComingSoonComponent) },
      { path: 'functions', loadComponent: () => import('./showtimes/admin-showtimes').then((m) => m.FunctionAdminComponent) },
      { path: 'users', loadComponent: () => import('./users/admin-users').then((m) => m.AdminUsersComponent) },
      { path: 'bar', loadComponent: () => import('./bar/admin-bar').then((m) => m.AdminBarComponent) },
      { path: 'rewards', loadComponent: () => import('./rewards/admin-rewards').then((m) => m.AdminRewardsComponent) },
      { path: 'config', loadComponent: () => import('./config/admin-config').then((m) => m.AdminConfigComponent) },
      { path: 'logs', loadComponent: () => import('./logs/admin-logs').then((m) => m.AdminLogsComponent) }
    ]
  }
];
