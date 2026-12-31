import { Reward } from '../../rewards/reward-api';

export const CATEGORIES = [
  { value: 'peliculas', label: 'Películas' },
  { value: 'bar', label: 'Bar' },
  { value: 'especial', label: 'Especiales' }
];

/** Sin descuentos: los puntos ya descuentan directamente al pagar */
export const TYPES = [
  { value: 'producto', label: 'Producto gratis' },
  { value: 'paquete', label: 'Paquete especial' },
  { value: 'experiencia', label: 'Experiencia VIP' },
  { value: 'codigo', label: 'Código promocional' },
  { value: 'bonus', label: 'Bonus extra' }
];

/** Tipos que se entregan en unidades, así que llevan stock */
export const needsStock = (type = ''): boolean => ['producto', 'paquete', 'experiencia'].includes(type);

/** Tipos que valen una cantidad de dinero */
export const needsValue = (type = ''): boolean => ['producto', 'paquete'].includes(type);

export const isOutOfStock = (reward: Reward): boolean =>
  needsStock(reward.tipo) && reward.stock !== null && reward.stock !== undefined && reward.stock <= 0;
