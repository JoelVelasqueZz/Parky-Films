import { Routes } from '@angular/router';

export const staffRoutes: Routes = [
  {
    path: '',
    loadComponent: () => import('./staff-layout/staff-layout').then((m) => m.StaffLayout),
    children: [
      { path: '', loadComponent: () => import('./staff-home/staff-home').then((m) => m.StaffHome) },
      {
        path: 'validar',
        loadComponent: () => import('./ticket-validator/ticket-validator').then((m) => m.TicketValidator)
      }
    ]
  }
];
