import { Routes } from '@angular/router';

import { adminGuard } from './core/auth/admin-guard';
import { authGuard } from './core/auth/auth-guard';
import { staffGuard } from './core/auth/staff-guard';
import { leavePurchase } from './features/booking/hold-store';

export const routes: Routes = [
  { path: 'home', loadComponent: () => import('./features/home/home').then((m) => m.Home) },
  { path: 'movies', loadComponent: () => import('./features/movies/movie-list/movie-list').then((m) => m.MovieList) },
  {
    path: 'movie/:id',
    loadComponent: () => import('./features/movies/movie-detail/movie-detail').then((m) => m.MovieDetail)
  },
  {
    path: 'ticket-purchase/:id',
    loadComponent: () => import('./features/booking/ticket-purchase/ticket-purchase').then((m) => m.TicketPurchase)
  },
  {
    path: 'seat-selection/:movieId/:funcionId',
    loadComponent: () => import('./features/booking/seat-selection/seat-selection').then((m) => m.SeatSelection),
    canActivate: [authGuard],
    canDeactivate: [leavePurchase]
  },
  {
    path: 'coming-soon',
    loadComponent: () => import('./features/movies/coming-soon/coming-soon').then((m) => m.ComingSoon)
  },
  {
    path: 'coming-soon/:id',
    loadComponent: () =>
      import('./features/movies/coming-soon-detail/coming-soon-detail').then((m) => m.ComingSoonDetail)
  },
  {
    path: 'bar',
    loadComponent: () => import('./features/bar/bar-list/bar-list').then((m) => m.BarList),
    canDeactivate: [leavePurchase]
  },
  {
    path: 'bar/:id',
    loadComponent: () => import('./features/bar/bar-detail/bar-detail').then((m) => m.BarDetail),
    canDeactivate: [leavePurchase]
  },
  {
    path: 'retiro',
    loadComponent: () => import('./features/bar/pickup/pickup').then((m) => m.Pickup),
    canActivate: [authGuard]
  },
  {
    path: 'cart',
    loadComponent: () => import('./features/booking/shopping-cart/shopping-cart').then((m) => m.ShoppingCart),
    canActivate: [authGuard],
    canDeactivate: [leavePurchase]
  },
  {
    path: 'checkout',
    loadComponent: () => import('./features/booking/checkout/checkout').then((m) => m.Checkout),
    canActivate: [authGuard],
    canDeactivate: [leavePurchase]
  },
  {
    path: 'order/:id',
    loadComponent: () => import('./features/booking/order-page/order-page').then((m) => m.OrderPage),
    canActivate: [authGuard]
  },
  {
    path: 'suggestions',
    loadComponent: () => import('./features/comments/suggestions/suggestions').then((m) => m.Suggestions),
    canActivate: [authGuard]
  },
  {
    path: 'rewards',
    loadComponent: () => import('./features/rewards/rewards/rewards').then((m) => m.Rewards),
    canActivate: [authGuard]
  },
  {
    path: 'order-history',
    loadComponent: () => import('./features/account/order-history/order-history').then((m) => m.OrderHistory),
    canActivate: [authGuard]
  },
  { path: 'orders', redirectTo: 'order-history', pathMatch: 'full' },
  {
    path: 'points-history',
    loadComponent: () => import('./features/rewards/points-history/points-history').then((m) => m.PointsHistory),
    canActivate: [authGuard]
  },
  {
    path: 'profile',
    loadComponent: () => import('./features/account/profile/profile').then((m) => m.Profile),
    canActivate: [authGuard]
  },
  {
    path: 'favorites',
    loadComponent: () => import('./features/account/favorites/favorites').then((m) => m.Favorites),
    canActivate: [authGuard]
  },
  {
    path: 'history',
    loadComponent: () => import('./features/account/activity-history/activity-history').then((m) => m.ActivityHistory),
    canActivate: [authGuard]
  },
  { path: 'buscar/:termino', loadComponent: () => import('./features/movies/search/search').then((m) => m.Search) },
  {
    path: 'terminos',
    data: { documento: 'terminos' },
    loadComponent: () => import('./features/legal/legal-page').then((m) => m.LegalPage)
  },
  {
    path: 'privacidad',
    data: { documento: 'privacidad' },
    loadComponent: () => import('./features/legal/legal-page').then((m) => m.LegalPage)
  },
  { path: 'soporte', loadComponent: () => import('./features/support/support-page').then((m) => m.SupportPage) },
  { path: 'login', loadComponent: () => import('./features/auth/login/login').then((m) => m.Login) },
  { path: 'register', loadComponent: () => import('./features/auth/register/register').then((m) => m.Register) },
  {
    path: 'forgot-password',
    loadComponent: () => import('./features/auth/forgot-password/forgot-password').then((m) => m.ForgotPassword)
  },
  {
    path: 'reset-password/:token',
    loadComponent: () => import('./features/auth/reset-password/reset-password').then((m) => m.ResetPassword)
  },
  {
    path: 'auth/oauth/callback',
    loadComponent: () => import('./features/auth/oauth-callback/oauth-callback').then((m) => m.OAuthCallback)
  },
  {
    path: 'admin',
    canActivate: [authGuard, adminGuard],
    loadChildren: () => import('./features/admin/admin.routes').then((m) => m.adminRoutes)
  },
  {
    path: 'empleado',
    canActivate: [authGuard, staffGuard],
    loadChildren: () => import('./features/staff/staff.routes').then((m) => m.staffRoutes)
  },
  { path: '', redirectTo: '/home', pathMatch: 'full' },
  { path: '**', redirectTo: '/home' }
];
