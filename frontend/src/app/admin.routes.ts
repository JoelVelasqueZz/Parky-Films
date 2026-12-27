import { Routes } from '@angular/router';

export const adminRoutes: Routes = [
  {
    path: '',
    loadComponent: () => import('./components/admin/admin-layout/admin-layout.component').then((m) => m.AdminLayoutComponent),
    children: [
      { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
      { path: 'dashboard', loadComponent: () => import('./components/admin/admin-dashboard/admin-dashboard.component').then((m) => m.AdminDashboardComponent) },
      { path: 'movies', loadComponent: () => import('./components/admin/admin-movies/admin-movies.component').then((m) => m.AdminMoviesComponent) },
      { path: 'coming-soon', loadComponent: () => import('./components/admin/admin-coming-soon/admin-coming-soon.component').then((m) => m.AdminComingSoonComponent) },
      { path: 'functions', loadComponent: () => import('./components/admin/function-admin/function-admin.component').then((m) => m.FunctionAdminComponent) },
      { path: 'users', loadComponent: () => import('./components/admin/admin-users/admin-users.component').then((m) => m.AdminUsersComponent) },
      { path: 'bar', loadComponent: () => import('./components/admin/admin-bar/admin-bar.component').then((m) => m.AdminBarComponent) },
      { path: 'rewards', loadComponent: () => import('./components/admin/admin-rewards/admin-rewards.component').then((m) => m.AdminRewardsComponent) },
      { path: 'config', loadComponent: () => import('./components/admin/admin-config/admin-config.component').then((m) => m.AdminConfigComponent) },
      { path: 'logs', loadComponent: () => import('./components/admin/admin-logs/admin-logs.component').then((m) => m.AdminLogsComponent) }
    ]
  }
];
