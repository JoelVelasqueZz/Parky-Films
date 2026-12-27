import { Routes } from '@angular/router';

import { adminGuard } from './core/auth/admin-guard';
import { authGuard } from './core/auth/auth-guard';

export const routes: Routes = [
  { path: 'home', loadComponent: () => import('./features/home/home').then((m) => m.HomeComponent) },
  { path: 'movies', loadComponent: () => import('./features/movies/movie-list/movie-list').then((m) => m.MovieListComponent) },
  { path: 'movie/:id', loadComponent: () => import('./features/movies/movie-detail/movie-detail').then((m) => m.MovieDetailComponent) },
  { path: 'ticket-purchase/:id', loadComponent: () => import('./features/booking/ticket-purchase/ticket-purchase').then((m) => m.TicketPurchaseComponent) },
  {
    path: 'seat-selection/:movieId/:funcionId/:cantidad',
    loadComponent: () => import('./features/booking/seat-selection/seat-selection').then((m) => m.SeatSelectionComponent),
    canActivate: [authGuard]
  },
  { path: 'coming-soon', loadComponent: () => import('./features/movies/coming-soon/coming-soon').then((m) => m.ComingSoonComponent) },
  { path: 'coming-soon/:id', loadComponent: () => import('./features/movies/coming-soon-detail/coming-soon-detail').then((m) => m.ComingSoonDetailComponent) },
  { path: 'bar', loadComponent: () => import('./features/bar/bar-list/bar-list').then((m) => m.BarListComponent) },
  { path: 'bar/:id', loadComponent: () => import('./features/bar/bar-detail/bar-detail').then((m) => m.BarDetailComponent) },
  {
    path: 'cart',
    loadComponent: () => import('./features/booking/shopping-cart/shopping-cart').then((m) => m.ShoppingCartComponent),
    canActivate: [authGuard]
  },
  {
    path: 'checkout',
    loadComponent: () => import('./features/booking/checkout/checkout').then((m) => m.CheckoutComponent),
    canActivate: [authGuard]
  },
  {
    path: 'suggestions',
    loadComponent: () => import('./features/comments/suggestions/suggestions').then((m) => m.SuggestionsComponent),
    canActivate: [authGuard]
  },
  {
    path: 'rewards',
    loadComponent: () => import('./features/rewards/rewards/rewards').then((m) => m.RewardsComponent),
    canActivate: [authGuard]
  },
  {
    path: 'order-history',
    loadComponent: () => import('./features/account/order-history/order-history').then((m) => m.OrderHistoryComponent),
    canActivate: [authGuard]
  },
  { path: 'orders', redirectTo: 'order-history', pathMatch: 'full' },
  {
    path: 'points-history',
    loadComponent: () => import('./features/rewards/points-history/points-history').then((m) => m.PointsHistoryComponent),
    canActivate: [authGuard]
  },
  {
    path: 'profile',
    loadComponent: () => import('./features/account/profile/profile').then((m) => m.ProfileComponent),
    canActivate: [authGuard]
  },
  {
    path: 'favorites',
    loadComponent: () => import('./features/account/favorites/favorites').then((m) => m.FavoritesComponent),
    canActivate: [authGuard]
  },
  {
    path: 'history',
    loadComponent: () => import('./features/account/activity-history/activity-history').then((m) => m.HistoryComponent),
    canActivate: [authGuard]
  },
  { path: 'buscar/:termino', loadComponent: () => import('./features/movies/search/search').then((m) => m.SearchComponent) },
  { path: 'login', loadComponent: () => import('./features/auth/login/login').then((m) => m.LoginComponent) },
  { path: 'register', loadComponent: () => import('./features/auth/register/register').then((m) => m.RegisterComponent) },
  { path: 'forgot-password', loadComponent: () => import('./features/auth/forgot-password/forgot-password').then((m) => m.ForgotPasswordComponent) },
  { path: 'reset-password/:token', loadComponent: () => import('./features/auth/reset-password/reset-password').then((m) => m.ResetPasswordComponent) },
  { path: 'auth/oauth/callback', loadComponent: () => import('./features/auth/oauth-callback/oauth-callback').then((m) => m.OAuthCallbackComponent) },
  {
    path: 'admin',
    canActivate: [authGuard, adminGuard],
    loadChildren: () => import('./features/admin/admin.routes').then((m) => m.adminRoutes)
  },
  { path: '', redirectTo: '/home', pathMatch: 'full' },
  { path: '**', redirectTo: '/home' }
];
