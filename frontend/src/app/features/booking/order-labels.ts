import { Order } from './order-api';

export const STATUS_TEXT: Record<Order['estado'], string> = {
  completada: 'Completada',
  pendiente: 'Pendiente',
  cancelada: 'Cancelada',
  reembolsada: 'Reembolsada'
};

/** Clase del sello de cada estado */
export const STATUS_CLASS: Record<Order['estado'], string> = {
  completada: 'ok',
  pendiente: 'alerta',
  cancelada: 'mal',
  reembolsada: 'mal'
};

const METHODS: Record<string, string> = { tarjeta: 'tarjeta de prueba', paypal: 'PayPal', puntos: 'puntos' };

/** Las compras anteriores pueden tener otros nombres: se muestran como están */
export const methodText = (method: string): string => METHODS[method] ?? method;

export const refundText = ({ reembolsoMonto, reembolsoEstado }: Order): string => {
  if (!reembolsoMonto) return '';
  const amount = `$${reembolsoMonto.toFixed(2)}`;
  return reembolsoEstado === 'pendiente' ? `Reembolso de ${amount} en camino` : `Se reembolsaron ${amount}`;
};
