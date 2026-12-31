import { Routes } from '@angular/router';

export const staffRoutes: Routes = [
  {
    path: '',
    loadComponent: () => import('./staff-layout/staff-layout').then((m) => m.StaffLayout),
    children: [
      { path: '', loadComponent: () => import('./staff-home/staff-home').then((m) => m.StaffHome) },
      {
        path: 'bar',
        title: 'Pedidos del bar',
        loadComponent: () => import('./bar-queue/bar-queue').then((m) => m.BarQueue)
      },
      {
        path: 'pantalla',
        title: 'Pantalla del bar',
        loadComponent: () => import('./bar-screen/bar-screen').then((m) => m.BarScreen)
      },
      {
        path: 'validar',
        title: 'Validar entradas',
        loadComponent: () => import('./ticket-validator/ticket-validator').then((m) => m.TicketValidator)
      }
    ]
  }
];
