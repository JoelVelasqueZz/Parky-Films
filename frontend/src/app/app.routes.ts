import { Routes } from '@angular/router';

import { adminGuard } from './core/auth/admin-guard';
import { authGuard } from './core/auth/auth-guard';
import { staffGuard } from './core/auth/staff-guard';
import { leavePurchase } from './features/booking/hold-store';

export const routes: Routes = [
  { path: 'home', title: 'Inicio', loadComponent: () => import('./features/home/home').then((m) => m.Home) },
  {
    path: 'movies',
    title: 'Cartelera',
    loadComponent: () => import('./features/movies/movie-list/movie-list').then((m) => m.MovieList)
  },
  {
    path: 'movie/:id',
    title: 'Película',
    loadComponent: () => import('./features/movies/movie-detail/movie-detail').then((m) => m.MovieDetail)
  },
  {
    path: 'ticket-purchase/:id',
    title: 'Elegir función',
    loadComponent: () => import('./features/booking/ticket-purchase/ticket-purchase').then((m) => m.TicketPurchase)
  },
  {
    path: 'seat-selection/:movieId/:funcionId',
    title: 'Elegir asientos',
    loadComponent: () => import('./features/booking/seat-selection/seat-selection').then((m) => m.SeatSelection),
    canActivate: [authGuard],
    canDeactivate: [leavePurchase]
  },
  {
    path: 'coming-soon',
    title: 'Estrenos',
    loadComponent: () => import('./features/movies/coming-soon/coming-soon').then((m) => m.ComingSoon)
  },
  {
    path: 'coming-soon/:id',
    title: 'Estreno',
    loadComponent: () =>
      import('./features/movies/coming-soon-detail/coming-soon-detail').then((m) => m.ComingSoonDetail)
  },
  {
    path: 'promociones',
    title: 'Promociones',
    loadComponent: () => import('./features/promotions/promotions/promotions').then((m) => m.Promotions),
    canDeactivate: [leavePurchase]
  },
  {
    path: 'bar',
    title: 'Bar',
    loadComponent: () => import('./features/bar/bar-list/bar-list').then((m) => m.BarList),
    canDeactivate: [leavePurchase]
  },
  {
    path: 'bar/:id',
    title: 'Bar',
    loadComponent: () => import('./features/bar/bar-detail/bar-detail').then((m) => m.BarDetail),
    canDeactivate: [leavePurchase]
  },
  {
    path: 'retiro',
    title: 'Retirar en el bar',
    loadComponent: () => import('./features/bar/pickup/pickup').then((m) => m.Pickup),
    canActivate: [authGuard]
  },
  {
    path: 'cart',
    title: 'Tu compra',
    loadComponent: () => import('./features/booking/shopping-cart/shopping-cart').then((m) => m.ShoppingCart),
    canActivate: [authGuard],
    canDeactivate: [leavePurchase]
  },
  {
    path: 'checkout',
    title: 'Pagar',
    loadComponent: () => import('./features/booking/checkout/checkout').then((m) => m.Checkout),
    canActivate: [authGuard],
    canDeactivate: [leavePurchase]
  },
  {
    path: 'order/:id',
    title: 'Tu entrada',
    loadComponent: () => import('./features/booking/order-page/order-page').then((m) => m.OrderPage),
    canActivate: [authGuard]
  },
  {
    path: 'suggestions',
    title: 'Sugerencias',
    loadComponent: () => import('./features/comments/suggestions/suggestions').then((m) => m.Suggestions),
    canActivate: [authGuard]
  },
  {
    path: 'rewards',
    title: 'Recompensas',
    loadComponent: () => import('./features/rewards/rewards/rewards').then((m) => m.Rewards),
    canActivate: [authGuard]
  },
  {
    path: 'order-history',
    title: 'Mis compras',
    loadComponent: () => import('./features/account/order-history/order-history').then((m) => m.OrderHistory),
    canActivate: [authGuard]
  },
  { path: 'orders', redirectTo: 'order-history', pathMatch: 'full' },
  {
    path: 'points-history',
    title: 'Historial de puntos',
    loadComponent: () => import('./features/rewards/points-history/points-history').then((m) => m.PointsHistory),
    canActivate: [authGuard]
  },
  {
    path: 'profile',
    title: 'Mi perfil',
    loadComponent: () => import('./features/account/profile/profile').then((m) => m.Profile),
    canActivate: [authGuard]
  },
  {
    path: 'favorites',
    title: 'Favoritas',
    loadComponent: () => import('./features/account/favorites/favorites').then((m) => m.Favorites),
    canActivate: [authGuard]
  },
  {
    path: 'history',
    title: 'Historial de películas',
    loadComponent: () => import('./features/account/activity-history/activity-history').then((m) => m.ActivityHistory),
    canActivate: [authGuard]
  },
  {
    path: 'buscar/:termino',
    title: 'Buscar',
    loadComponent: () => import('./features/movies/search/search').then((m) => m.Search)
  },
  {
    path: 'terminos',
    title: 'Términos de compra',
    data: { documento: 'terminos' },
    loadComponent: () => import('./features/legal/legal-page').then((m) => m.LegalPage)
  },
  {
    path: 'privacidad',
    title: 'Política de privacidad',
    data: { documento: 'privacidad' },
    loadComponent: () => import('./features/legal/legal-page').then((m) => m.LegalPage)
  },
  {
    path: 'soporte',
    title: 'Ayuda y soporte',
    loadComponent: () => import('./features/support/support-page').then((m) => m.SupportPage)
  },
  {
    path: 'login',
    title: 'Iniciar sesión',
    loadComponent: () => import('./features/auth/login/login').then((m) => m.Login)
  },
  {
    path: 'register',
    title: 'Crear cuenta',
    loadComponent: () => import('./features/auth/register/register').then((m) => m.Register)
  },
  {
    path: 'forgot-password',
    title: 'Recuperar contraseña',
    loadComponent: () => import('./features/auth/forgot-password/forgot-password').then((m) => m.ForgotPassword)
  },
  {
    path: 'reset-password/:token',
    title: 'Contraseña nueva',
    loadComponent: () => import('./features/auth/reset-password/reset-password').then((m) => m.ResetPassword)
  },
  {
    path: 'auth/oauth/callback',
    title: 'Iniciar sesión',
    loadComponent: () => import('./features/auth/oauth-callback/oauth-callback').then((m) => m.OAuthCallback)
  },
  {
    path: 'admin',
    title: 'Administración',
    canActivate: [authGuard, adminGuard],
    loadChildren: () => import('./features/admin/admin.routes').then((m) => m.adminRoutes)
  },
  {
    path: 'empleado',
    title: 'Personal',
    canActivate: [authGuard, staffGuard],
    loadChildren: () => import('./features/staff/staff.routes').then((m) => m.staffRoutes)
  },
  { path: '', redirectTo: '/home', pathMatch: 'full' },
  {
    path: '**',
    title: 'Página no encontrada',
    loadComponent: () => import('./core/layout/not-found/not-found').then((m) => m.NotFound)
  }
];
