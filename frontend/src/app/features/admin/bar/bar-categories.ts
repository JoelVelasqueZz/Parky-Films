/** Categorías que ofrece el panel, cada una con su color de etiqueta */
const CATEGORY_COLORS: Record<string, string> = {
  canguil: 'bg-warning',
  bebidas: 'bg-primary',
  snacks: 'bg-warning',
  dulces: 'bg-info',
  combos: 'bg-danger',
  helados: 'bg-success',
  comida: 'bg-secondary',
  otros: 'bg-secondary'
};

export const BAR_CATEGORIES = Object.keys(CATEGORY_COLORS);

export function categoryColor(category: string): string {
  return CATEGORY_COLORS[category.toLowerCase()] ?? 'bg-secondary';
}
