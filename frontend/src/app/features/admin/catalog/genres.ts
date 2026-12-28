/** Géneros que ofrece el panel, cada uno con su color de etiqueta */
const GENRE_COLORS: Record<string, string> = {
  Acción: 'danger',
  Aventura: 'warning',
  Comedia: 'success',
  Drama: 'primary',
  Terror: 'dark',
  Romance: 'info',
  'Ciencia Ficción': 'secondary',
  Fantasía: 'purple',
  Animación: 'orange',
  Misterio: 'indigo'
};

export const GENRES = Object.keys(GENRE_COLORS);

export function genreColor(genre: string): string {
  return GENRE_COLORS[genre] ?? 'primary';
}
