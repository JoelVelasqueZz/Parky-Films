/** Comprobaciones comunes: lo que no cumple recibe 400 y no llega a la base de datos */
const { body } = require('express-validator');

const MAX_ENTERO = 2147483647; // integer de PostgreSQL
const MAX_PRECIO = 9999.99;
const SALAS = ['Sala 1', 'Sala 2', 'Sala 3', 'Sala 4', 'Sala 5', 'Sala VIP', 'Sala IMAX', 'Sala Premium'];
const FORMATOS = ['2D', '3D', 'IMAX', '4DX', 'ScreenX'];

const esSimple = (v) => typeof v === 'number' || typeof v === 'string';

const esEntero = (v, min = 1, max = MAX_ENTERO) =>
  esSimple(v) && /^-?\d+$/.test(String(v)) && Number(v) >= min && Number(v) <= max;

const esDecimal = (v, min = 0.01, max = MAX_PRECIO) =>
  esSimple(v) && /^\d+(\.\d+)?$/.test(String(v)) && Number(v) >= min && Number(v) <= max;

const esTexto = (v, max, min = 1) => typeof v === 'string' && v.trim().length >= min && v.length <= max;

const esUUID = (v) => typeof v === 'string' && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(v);

// AAAA-MM-DD que exista en el calendario
const esFecha = (v) => {
  const partes = typeof v === 'string' && /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  if (!partes) return false;
  const [anio, mes, dia] = partes.slice(1).map(Number);
  const fecha = new Date(Date.UTC(anio, mes - 1, dia));
  return anio >= 1800 && fecha.getUTCMonth() === mes - 1 && fecha.getUTCDate() === dia;
};

// La fecha sola o con hora, como la devuelve la API
const esFechaHora = (v) => typeof v === 'string' && esFecha(v.slice(0, 10)) &&
  /^(T([01]\d|2[0-3]):[0-5]\d(:[0-5]\d(\.\d{1,6})?)?(Z|[+-]\d{2}:\d{2})?)?$/.test(v.slice(10));

const esHora = (v) => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(v);

const esCorreo = (v) => esTexto(v, 255) && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);

/** Regla para un campo del cuerpo. Con `opcional`, admite que falte o sea null */
const campo = (nombre, prueba, mensaje, { opcional = false } = {}) => {
  const regla = opcional ? body(nombre).optional({ nullable: true }) : body(nombre);
  return regla.custom((valor) => {
    if (!prueba(valor)) throw new Error(mensaje);
    return true;
  });
};

// ==================== PARÁMETROS DE RUTA ====================

const PARAMETROS = {
  fecha: esFecha,
  funcionId: esUUID,
  orderId: esUUID,
  puntos: (v) => esEntero(v, 0),
  points: (v) => esEntero(v, 0)
};
['id', 'peliculaId', 'pelicula_id', 'userId', 'comentario_id', 'reply_id'].forEach((nombre) => {
  PARAMETROS[nombre] = (v) => esEntero(v);
});

/** Comprueba los identificadores y fechas de las rutas de un router */
const validarParametros = (router) => {
  Object.entries(PARAMETROS).forEach(([nombre, prueba]) => {
    router.param(nombre, (req, res, next, valor) => {
      if (prueba(valor)) return next();
      const mensaje = `El valor de "${nombre}" no es válido`;
      res.status(400).json({ success: false, error: mensaje, message: mensaje });
    });
  });
};

// ==================== CONSULTA (?page=1&...) ====================

const CONSULTA = {
  page: (v) => esEntero(v, 1, 1000000),
  limit: (v) => esEntero(v, 1, 500),
  offset: (v) => esEntero(v, 0),
  days: (v) => esEntero(v, 1, 3650),
  anio: (v) => esEntero(v),
  puntos: (v) => esEntero(v),
  usuario_id: (v) => esEntero(v),
  recompensa_id: (v) => esEntero(v)
};
['fechaInicio', 'fechaFin', 'fechaDesde', 'fechaHasta', 'fecha_desde', 'fecha_hasta', 'start_date', 'end_date'].forEach((nombre) => {
  CONSULTA[nombre] = esFechaHora;
});

// PostgreSQL no admite el carácter nulo en los textos
const tieneNulo = (v) => {
  if (typeof v === 'string') return v.includes('\0');
  return v !== null && typeof v === 'object' && Object.entries(v).some(([clave, valor]) => tieneNulo(clave) || tieneNulo(valor));
};

/** Comprueba la consulta de cualquier ruta. Un valor vacío equivale a no enviarlo */
const validarConsulta = (req, res, next) => {
  const rechazar = (mensaje) => res.status(400).json({ success: false, error: mensaje, message: mensaje });

  if (/%00/.test(req.originalUrl) || tieneNulo(req.body)) return rechazar('La petición tiene caracteres no permitidos');

  for (const [nombre, valor] of Object.entries(req.query)) {
    if (valor === '') delete req.query[nombre];
    else if (typeof valor !== 'string' || (Object.hasOwn(CONSULTA, nombre) && !CONSULTA[nombre](valor))) {
      return rechazar('Un filtro de la consulta no es válido');
    }
  }
  next();
};

module.exports = {
  MAX_ENTERO, MAX_PRECIO, SALAS, FORMATOS,
  esEntero, esDecimal, esTexto, esUUID, esFecha, esFechaHora, esHora, esCorreo,
  campo, validarParametros, validarConsulta
};
