export const formatLogDate = (value: string): string =>
  new Date(value).toLocaleString('es-ES', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });

/** «Hace 5 minutos»; a diferencia de `timeAgo`, sigue contando en días pasada la semana */
export function timeSince(value: string): string {
  const minutes = Math.floor((Date.now() - new Date(value).getTime()) / 60000);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);

  if (minutes < 1) return 'Hace un momento';
  if (minutes < 60) return `Hace ${minutes} minuto${minutes > 1 ? 's' : ''}`;
  if (hours < 24) return `Hace ${hours} hora${hours > 1 ? 's' : ''}`;
  return `Hace ${days} día${days > 1 ? 's' : ''}`;
}

export const formatMoney = (amount: number): string =>
  new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'USD' }).format(amount);
