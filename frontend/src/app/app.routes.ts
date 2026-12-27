import { Routes } from '@angular/router';

import { adminGuard } from './guards/admin.guard';
import { authGuard } from './guards/auth.guard';

export const routes: Routes = [
  { path: 'home', loadComponent: () => import('./components/home/home.component').then((m) => m.HomeComponent) },
  { path: 'movies', loadComponent: () => import('./components/movie-list/movie-list.component').then((m) => m.MovieListComponent) },
  { path: 'movie/:id', loadComponent: () => import('./components/movie-detail/movie-detail.component').then((m) => m.MovieDetailComponent) },
  { path: 'ticket-purchase/:id', loadComponent: () => import('./components/ticket-purchase/ticket-purchase.component').then((m) => m.TicketPurchaseComponent) },
  {
    path: 'seat-selection/:movieId/:funcionId/:cantidad',
    loadComponent: () => import('./components/seat-selection/seat-selection.component').then((m) => m.SeatSelectionComponent),
    canActivate: [authGuard]
  },
  { path: 'coming-soon', loadComponent: () => import('./components/coming-soon/coming-soon.component').then((m) => m.ComingSoonComponent) },
  { path: 'coming-soon/:id', loadComponent: () => import('./components/coming-soon-detail/coming-soon-detail.component').then((m) => m.ComingSoonDetailComponent) },
  { path: 'bar', loadComponent: () => import('./components/bar-list/bar-list.component').then((m) => m.BarListComponent) },
  { path: 'bar/:id', loadComponent: () => import('./components/bar-detail/bar-detail.component').then((m) => m.BarDetailComponent) },
  {
    path: 'cart',
    loadComponent: () => import('./components/shopping-cart/shopping-cart.component').then((m) => m.ShoppingCartComponent),
    canActivate: [authGuard]
  },
  {
    path: 'checkout',
    loadComponent: () => import('./components/checkout/checkout.component').then((m) => m.CheckoutComponent),
    canActivate: [authGuard]
  },
  {
    path: 'suggestions',
    loadComponent: () => import('./components/suggestions/suggestions.component').then((m) => m.SuggestionsComponent),
    canActivate: [authGuard]
  },
  {
    path: 'rewards',
    loadComponent: () => import('./components/rewards/rewards.component').then((m) => m.RewardsComponent),
    canActivate: [authGuard]
  },
  {
    path: 'order-history',
    loadComponent: () => import('./components/order-history/order-history.component').then((m) => m.OrderHistoryComponent),
    canActivate: [authGuard]
  },
  { path: 'orders', redirectTo: 'order-history', pathMatch: 'full' },
  {
    path: 'points-history',
    loadComponent: () => import('./components/points-history/points-history.component').then((m) => m.PointsHistoryComponent),
    canActivate: [authGuard]
  },
  {
    path: 'profile',
    loadComponent: () => import('./components/profile/profile.component').then((m) => m.ProfileComponent),
    canActivate: [authGuard]
  },
  {
    path: 'favorites',
    loadComponent: () => import('./components/favorites/favorites.component').then((m) => m.FavoritesComponent),
    canActivate: [authGuard]
  },
  {
    path: 'history',
    loadComponent: () => import('./components/history/history.component').then((m) => m.HistoryComponent),
    canActivate: [authGuard]
  },
  { path: 'buscar/:termino', loadComponent: () => import('./components/search/search.component').then((m) => m.SearchComponent) },
  { path: 'login', loadComponent: () => import('./components/login/login.component').then((m) => m.LoginComponent) },
  { path: 'register', loadComponent: () => import('./components/register/register.component').then((m) => m.RegisterComponent) },
  { path: 'forgot-password', loadComponent: () => import('./components/forgot-password/forgot-password.component').then((m) => m.ForgotPasswordComponent) },
  { path: 'reset-password/:token', loadComponent: () => import('./components/reset-password/reset-password.component').then((m) => m.ResetPasswordComponent) },
  { path: 'auth/oauth/callback', loadComponent: () => import('./components/oauth-callback/oauth-callback.component').then((m) => m.OAuthCallbackComponent) },
  {
    path: 'admin',
    canActivate: [authGuard, adminGuard],
    loadChildren: () => import('./admin.routes').then((m) => m.adminRoutes)
  },
  { path: '', redirectTo: '/home', pathMatch: 'full' },
  { path: '**', redirectTo: '/home' }
];
