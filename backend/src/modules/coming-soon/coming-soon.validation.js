const { campo, esTexto, esEntero, esFechaHora } = require('../../shared/middleware/validators');
const { IDS_CLASIFICACION } = require('../showtimes/catalog');
const validation = require('../../shared/middleware/validation');
const { badRequest } = require('../../shared/errors');

const texto = (nombre, max) =>
  campo(nombre, (v) => esTexto(v, max, 0), `"${nombre}" debe ser un texto de hasta ${max} caracteres`, { opcional: true });

// Tipo y tamaño de cada campo
const validarTipos = [
  texto('titulo', 255), texto('sinopsis', 5000), texto('poster', 500), texto('estudio', 500), texto('genero', 100),
  texto('director', 255), texto('trailer', 255), texto('duracion', 50),
  campo('fechaEstreno', esFechaHora, 'La fecha de estreno no es válida', { opcional: true }),
  campo('actores', (v) => Array.isArray(v) && v.length <= 50 && v.every((a) => esTexto(a, 255)), 'Los actores deben ser una lista de nombres', { opcional: true }),
  campo('duracionMinutos', (v) => esEntero(v, 1, 600), 'La duración en minutos debe estar entre 1 y 600', { opcional: true }),
  campo('clasificacion', (v) => IDS_CLASIFICACION.includes(v), 'La clasificación no existe', { opcional: true }),
  validation
];

// ==================== REGLAS DE UN ESTRENO ====================

const OBLIGATORIOS = {
  titulo: ['El título es obligatorio', 'El título no puede estar vacío'],
  sinopsis: ['La sinopsis es obligatoria', 'La sinopsis no puede estar vacía'],
  director: ['El director es obligatorio', 'El director no puede estar vacío'],
  genero: ['El género es obligatorio', 'El género no puede estar vacío']
};

const esUrl = (texto) => {
  try {
    return ['http:', 'https:'].includes(new URL(texto).protocol);
  } catch {
    return false;
  }
};
const esRutaDeAssets = (ruta) => typeof ruta === 'string' && ruta.startsWith('assets/') && /\.(jpg|png|jpeg|webp)$/.test(ruta);
const esIdDeYouTube = (id) => typeof id === 'string' && /^[a-zA-Z0-9_-]{11}$/.test(id);

const problemaDeFecha = (fechaEstreno) => {
  const fecha = new Date(fechaEstreno);
  const hoy = new Date();
  hoy.setHours(0, 0, 0, 0);
  if (isNaN(fecha.getTime())) return 'La fecha de estreno tiene un formato inválido (use YYYY-MM-DD)';
  if (fecha < hoy) return 'La fecha de estreno debe ser futura';
};

/** En un cambio solo se revisa lo que llega */
const problemas = (estreno, esCambio) => {
  const fields = [];
  const fallo = (field, message) => fields.push({ field, message });

  Object.entries(OBLIGATORIOS).forEach(([nombre, [falta, vacio]]) => {
    if (esCambio && estreno[nombre] === undefined) return;
    if (!estreno[nombre]?.trim()) fallo(nombre, esCambio ? vacio : falta);
  });

  const { fechaEstreno, poster, trailer, actores } = estreno;
  if (!esCambio || fechaEstreno !== undefined) {
    const problema = fechaEstreno
      ? problemaDeFecha(fechaEstreno)
      : esCambio ? 'La fecha de estreno no puede estar vacía' : 'La fecha de estreno es obligatoria';
    if (problema) fallo('fechaEstreno', problema);
  }
  if (poster && !esUrl(poster) && !esRutaDeAssets(poster)) fallo('poster', 'El poster debe ser una URL válida o una ruta de assets válida');
  if (trailer && !esIdDeYouTube(trailer)) fallo('trailer', 'El trailer debe ser un ID válido de YouTube (11 caracteres)');
  if (actores !== undefined && !Array.isArray(actores)) fallo('actores', 'Los actores deben ser un array');
  return fields;
};

const validarReglas = (esCambio) => (req, res, next) => {
  const fields = problemas(req.body, esCambio);
  next(fields.length ? badRequest('Datos de próximo estreno inválidos', 'INVALID_DATA', fields) : undefined);
};

module.exports = {
  validarNuevoEstreno: [...validarTipos, validarReglas(false)],
  validarCambioDeEstreno: [...validarTipos, validarReglas(true)]
};
