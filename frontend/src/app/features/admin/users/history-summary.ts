import { User } from '../../../core/auth/auth-session';
import { HistoryItem } from '../../account/local-library';

/** Texto de la ventana «Ver historial de actividad» */
export function historySummary(user: User, history: HistoryItem[]): string {
  if (history.length === 0) return `📋 ${user.nombre} no tiene historial de actividad.`;

  const seen = history.filter((item) => item.tipoAccion === 'vista').length;
  const bought = history.filter((item) => item.tipoAccion === 'comprada').length;
  const genres = new Set(history.map((item) => item.genero)).size;

  let text = `📋 Historial de ${user.nombre}\n`;
  text += `═══════════════════════════════\n\n`;
  text += `📊 RESUMEN:\n`;
  text += `• Total actividades: ${history.length}\n`;
  text += `• Películas vistas: ${seen}\n`;
  text += `• Películas compradas: ${bought}\n`;
  text += `• Géneros diferentes: ${genres}\n\n`;
  text += `🎬 ÚLTIMAS 10 ACTIVIDADES:\n`;
  text += `─────────────────────────────\n`;

  history.slice(0, 10).forEach((item, index) => {
    const kind = item.tipoAccion === 'vista' ? '👁️ Vista' : '🛒 Comprada';
    const when = new Date(item.fechaVista);
    const date = when.toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric' });
    const time = when.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });

    text += `${index + 1}. ${kind} - ${item.titulo}\n`;
    text += `   📅 ${date} a las ${time}\n`;
    text += `   🎭 ${item.genero} (${item.anio})\n\n`;
  });

  if (history.length > 10) text += `... y ${history.length - 10} actividades más\n\n`;

  text += `═══════════════════════════════\n`;
  text += `📈 Para análisis más detallado, exporta el reporte de usuarios`;
  return text;
}
