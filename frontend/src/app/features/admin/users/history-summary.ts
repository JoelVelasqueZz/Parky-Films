import { HistoryItem } from '../../account/local-library';

const SHOWN = 10;

/** Los párrafos de la ventana «Ver historial de actividad» */
export function historySummary(history: HistoryItem[]): string[] {
  if (history.length === 0) return ['Todavía no tiene actividad.'];

  const count = (kind: HistoryItem['tipoAccion']) => history.filter((item) => item.tipoAccion === kind).length;
  const genres = new Set(history.map((item) => item.genero)).size;
  const rest = history.length - SHOWN;
  return [
    `${count('vista')} películas vistas y ${count('comprada')} compradas, de ${genres} género(s).`,
    ...history.slice(0, SHOWN).map((item) => {
      const date = new Date(item.fechaVista).toLocaleString('es-EC', { dateStyle: 'medium', timeStyle: 'short' });
      return `${item.titulo}: ${item.tipoAccion} el ${date}`;
    }),
    ...(rest > 0 ? [`Y ${rest} más.`] : [])
  ];
}
