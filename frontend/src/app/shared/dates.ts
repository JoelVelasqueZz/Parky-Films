/** Lee solo el día de una fecha de la API («2027-01-07» o «2027-01-07T05:00:00Z») sin que la zona horaria la corra. */
export function dateOnly(fecha: string): Date {
  return new Date((fecha || '').substring(0, 10) + 'T00:00:00');
}

/** Un día («2027-01-07») en la zona de quien usa la web; toISOString daría el de Greenwich */
export const dayOf = (date: Date): string =>
  [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((part) => String(part).padStart(2, '0')).join('-');

export const today = (): string => dayOf(new Date());

/** Días que faltan desde hoy; 0 si es hoy, negativo si ya pasó. */
export function daysUntil(fecha: string): number {
  const hoy = new Date();
  hoy.setHours(0, 0, 0, 0);
  return Math.round((dateOnly(fecha).getTime() - hoy.getTime()) / 86400000);
}

/** Fecha corta con hora, para listas de compras, comentarios y movimientos */
export const formatDateTime = (value: string): string =>
  new Date(value).toLocaleDateString('es-ES', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });

/** «Hace 5 minutos», «Hace 2 días»; a partir de una semana, la fecha */
export function timeAgo(value: string): string {
  const date = new Date(value);
  const minutes = Math.floor((Date.now() - date.getTime()) / 60000);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);

  if (minutes < 1) return 'Hace un momento';
  if (minutes < 60) return `Hace ${minutes} ${minutes === 1 ? 'minuto' : 'minutos'}`;
  if (hours < 24) return `Hace ${hours} ${hours === 1 ? 'hora' : 'horas'}`;
  if (days < 7) return `Hace ${days} ${days === 1 ? 'día' : 'días'}`;
  return date.toLocaleDateString('es-ES');
}
