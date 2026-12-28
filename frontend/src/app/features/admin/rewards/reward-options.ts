import { Reward } from '../../rewards/reward-api';

export const CATEGORIES = [
  { value: 'peliculas', label: 'Películas', icon: 'fas fa-film', color: 'bg-primary' },
  { value: 'bar', label: 'Bar & Comida', icon: 'fas fa-utensils', color: 'bg-success' },
  { value: 'especial', label: 'Especiales', icon: 'fas fa-star', color: 'bg-warning' },
  { value: 'descuentos', label: 'Descuentos', icon: 'fas fa-percent', color: 'bg-info' }
];

export const TYPES = [
  { value: 'descuento', label: 'Descuento %', icon: 'fas fa-percent' },
  { value: 'producto', label: 'Producto Gratis', icon: 'fas fa-gift' },
  { value: 'paquete', label: 'Paquete Especial', icon: 'fas fa-box' },
  { value: 'experiencia', label: 'Experiencia VIP', icon: 'fas fa-crown' },
  { value: 'codigo', label: 'Código Promocional', icon: 'fas fa-ticket-alt' },
  { value: 'bonus', label: 'Bonus Extra', icon: 'fas fa-plus-circle' }
];

/** Tipos que se entregan en unidades, así que llevan stock */
export const needsStock = (type = ''): boolean => ['producto', 'paquete', 'experiencia'].includes(type);

/** Tipos que valen una cantidad (porcentaje o dinero) */
export const needsValue = (type = ''): boolean => ['descuento', 'producto', 'paquete'].includes(type);

export const isOutOfStock = (reward: Reward): boolean =>
  needsStock(reward.tipo) && reward.stock !== null && reward.stock !== undefined && reward.stock <= 0;
