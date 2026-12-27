import { Routes } from '@angular/router';

import { HomeComponent } from './components/home/home.component';
import { MovieListComponent } from './components/movie-list/movie-list.component';
import { MovieDetailComponent } from './components/movie-detail/movie-detail.component';
import { TicketPurchaseComponent } from './components/ticket-purchase/ticket-purchase.component';
import { ShoppingCartComponent } from './components/shopping-cart/shopping-cart.component';
import { CheckoutComponent } from './components/checkout/checkout.component';
import { SearchComponent } from './components/search/search.component';
import { LoginComponent } from './components/login/login.component';
import { RegisterComponent } from './components/register/register.component';
import { SeatSelectionComponent } from './components/seat-selection/seat-selection.component';
import { AuthGuard } from './guards/auth.guard';
import { ComingSoonComponent } from './components/coming-soon/coming-soon.component';
import { ComingSoonDetailComponent } from './components/coming-soon-detail/coming-soon-detail.component';
import { ProfileComponent } from './components/profile/profile.component';
import { FavoritesComponent } from './components/favorites/favorites.component';
import { HistoryComponent } from './components/history/history.component';
import { AdminGuard } from './guards/admin.guard';
import { BarListComponent } from './components/bar-list/bar-list.component';
import { BarDetailComponent } from './components/bar-detail/bar-detail.component';
import { AdminLogsComponent } from './components/admin/admin-logs/admin-logs.component';
import { AdminLayoutComponent } from './components/admin/admin-layout/admin-layout.component';
import { AdminDashboardComponent } from './components/admin/admin-dashboard/admin-dashboard.component';
import { AdminMoviesComponent } from './components/admin/admin-movies/admin-movies.component';
import { AdminUsersComponent } from './components/admin/admin-users/admin-users.component';
import { AdminBarComponent } from './components/admin/admin-bar/admin-bar.component';
import { AdminComingSoonComponent } from './components/admin/admin-coming-soon/admin-coming-soon.component';
import { FunctionAdminComponent } from './components/admin/function-admin/function-admin.component';
import { AdminRewardsComponent } from './components/admin/admin-rewards/admin-rewards.component';
import { AdminConfigComponent } from './components/admin/admin-config/admin-config.component';
import { RewardsComponent } from './components/rewards/rewards.component';
import { OrderHistoryComponent } from './components/order-history/order-history.component';
import { PointsHistoryComponent } from './components/points-history/points-history.component';
import { ForgotPasswordComponent } from './components/forgot-password/forgot-password.component';
import { ResetPasswordComponent } from './components/reset-password/reset-password.component';
import { OAuthCallbackComponent } from './components/oauth-callback/oauth-callback.component';
import { SuggestionsComponent } from './components/suggestions/suggestions.component';

export const routes: Routes = [
  { path: 'home', component: HomeComponent },
  { path: 'movies', component: MovieListComponent },
  { path: 'movie/:id', component: MovieDetailComponent },
  { path: 'ticket-purchase/:id', component: TicketPurchaseComponent },
  {
    path: 'seat-selection/:movieId/:funcionId/:cantidad',
    component: SeatSelectionComponent,
    canActivate: [AuthGuard]
  },
  { path: 'coming-soon', component: ComingSoonComponent },
  { path: 'coming-soon/:id', component: ComingSoonDetailComponent },
  { path: 'bar', component: BarListComponent },
  { path: 'bar/:id', component: BarDetailComponent },
  {
    path: 'cart',
    component: ShoppingCartComponent,
    canActivate: [AuthGuard]
  },
  {
    path: 'checkout',
    component: CheckoutComponent,
    canActivate: [AuthGuard]
  },
  {
    path: 'suggestions',
    component: SuggestionsComponent,
    canActivate: [AuthGuard]
  },
  {
    path: 'rewards',
    component: RewardsComponent,
    canActivate: [AuthGuard]
  },
  {
    path: 'order-history',
    component: OrderHistoryComponent,
    canActivate: [AuthGuard]
  },
  { path: 'orders', redirectTo: 'order-history', pathMatch: 'full' },
  {
    path: 'points-history',
    component: PointsHistoryComponent,
    canActivate: [AuthGuard]
  },
  {
    path: 'profile',
    component: ProfileComponent,
    canActivate: [AuthGuard]
  },
  {
    path: 'favorites',
    component: FavoritesComponent,
    canActivate: [AuthGuard]
  },
  {
    path: 'history',
    component: HistoryComponent,
    canActivate: [AuthGuard]
  },
  { path: 'buscar/:termino', component: SearchComponent },
  { path: 'login', component: LoginComponent },
  { path: 'register', component: RegisterComponent },
  { path: 'forgot-password', component: ForgotPasswordComponent },
  { path: 'reset-password/:token', component: ResetPasswordComponent },
  { path: 'auth/oauth/callback', component: OAuthCallbackComponent },
  {
    path: 'admin',
    component: AdminLayoutComponent,
    canActivate: [AuthGuard, AdminGuard],
    children: [
      { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
      { path: 'dashboard', component: AdminDashboardComponent },
      { path: 'movies', component: AdminMoviesComponent },
      { path: 'coming-soon', component: AdminComingSoonComponent },
      { path: 'functions', component: FunctionAdminComponent },
      { path: 'users', component: AdminUsersComponent },
      { path: 'bar', component: AdminBarComponent },
      { path: 'rewards', component: AdminRewardsComponent },
      { path: 'config', component: AdminConfigComponent },
      { path: 'logs', component: AdminLogsComponent }
    ]
  },
  { path: '', redirectTo: '/home', pathMatch: 'full' },
  { path: '**', redirectTo: '/home' }
];
