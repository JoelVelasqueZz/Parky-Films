/** Copia en el navegador de favoritas e historial, para cuando la API no responde */

export interface FavoriteMovie {
  peliculaId: number;
  titulo: string;
  poster: string;
  genero: string;
  anio: number;
  rating: number;
  fechaAgregada: string;
}

export interface HistoryItem {
  peliculaId: number;
  titulo: string;
  poster: string;
  genero: string;
  anio: number;
  fechaVista: string;
  tipoAccion: 'vista' | 'comprada';
}

export interface UserStats {
  totalVistas: number;
  generoFavorito: string;
  ultimaActividad: string | null;
}

const HISTORY_LIMIT = 50;

function read<T>(key: string): T[] {
  try {
    return JSON.parse(localStorage.getItem(key) ?? '[]');
  } catch (error) {
    console.error('Error al leer los datos locales:', error);
    return [];
  }
}

/** `false` si el navegador no deja guardar */
function write(key: string, items: unknown[]): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(items));
    return true;
  } catch (error) {
    console.error('Error al guardar los datos locales:', error);
    return false;
  }
}

const favoritesKey = (userId: number) => `favorites_${userId}`;
const historyKey = (userId: number) => `history_${userId}`;

const localFavorites = (userId: number) => read<FavoriteMovie>(favoritesKey(userId));

const localHistory = (userId: number) =>
  read<HistoryItem>(historyKey(userId)).sort(
    (a, b) => new Date(b.fechaVista).getTime() - new Date(a.fechaVista).getTime()
  );

export const isLocalFavorite = (userId: number, movieId: number): boolean =>
  localFavorites(userId).some((favorite) => favorite.peliculaId === movieId);

export function addLocalFavorite(userId: number, movie: FavoriteMovie): boolean {
  if (isLocalFavorite(userId, movie.peliculaId)) return false;
  return write(favoritesKey(userId), [
    ...localFavorites(userId),
    { ...movie, fechaAgregada: new Date().toISOString() }
  ]);
}

export const removeLocalFavorite = (userId: number, movieId: number): boolean =>
  write(
    favoritesKey(userId),
    localFavorites(userId).filter((favorite) => favorite.peliculaId !== movieId)
  );

/** Una película se anota una sola vez al día */
export function addLocalHistory(userId: number, entry: HistoryItem): boolean {
  const history = localHistory(userId);
  const sameDay = (date: string) => new Date(date).toDateString() === new Date(entry.fechaVista).toDateString();
  if (history.some((item) => item.peliculaId === entry.peliculaId && sameDay(item.fechaVista))) return false;

  const added = [{ ...entry, fechaVista: new Date().toISOString() }, ...history];
  return write(historyKey(userId), added.slice(0, HISTORY_LIMIT));
}

export function localStats(userId: number): UserStats {
  const history = localHistory(userId);

  const genres: Record<string, number> = {};
  for (const { genero } of [...localFavorites(userId), ...history]) {
    if (genero) genres[genero] = (genres[genero] ?? 0) + 1;
  }

  return {
    totalVistas: history.length,
    generoFavorito: Object.keys(genres).reduce((a, b) => (genres[a] > genres[b] ? a : b), 'Ninguno'),
    ultimaActividad: history[0]?.fechaVista ?? null
  };
}
