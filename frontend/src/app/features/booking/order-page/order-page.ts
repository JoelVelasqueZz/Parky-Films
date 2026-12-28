import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';

import { OrderApi } from '../order-api';
import { OrderDetail } from '../order-detail/order-detail';

/** Lo que solo se sabe al terminar de pagar; lo deja la página de pago al llevar aquí */
interface JustBought {
  puntos: number;
  correo: string | null;
}

@Component({
  selector: 'app-order-page',
  templateUrl: './order-page.html',
  styleUrl: './order-page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, OrderDetail]
})
export class OrderPage {
  private orderApi = inject(OrderApi);

  private readonly id = inject(ActivatedRoute).snapshot.paramMap.get('id') ?? '';

  protected readonly bought: JustBought | null = history.state?.compra ?? null;
  protected readonly order = rxResource({ stream: () => this.orderApi.getOrderById(this.id) });
  protected readonly hasTickets = computed(() => !!this.order.value()?.itemsPeliculas.length);
}
