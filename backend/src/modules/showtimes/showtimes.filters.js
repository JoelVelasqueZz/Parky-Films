/** Filtros de la cartelera: ?fecha&formato&idioma&clasificacion&horario. Los usan /functions y /movies */
const { FORMATOS, esFecha } = require('../../shared/middleware/validators');
const { IDS_CLASIFICACION, IDS_IDIOMA } = require('./catalog');
const { badRequest } = require('../../shared/errors');

const HORARIOS = {
  manana: "f.hora < '12:00'",
  tarde: "f.hora >= '12:00' AND f.hora < '18:00'",
  noche: "f.hora >= '18:00'"
};

const VALIDOS = {
  fecha: esFecha,
  formato: (v) => FORMATOS.includes(v),
  idioma: (v) => IDS_IDIOMA.includes(v),
  clasificacion: (v) => IDS_CLASIFICACION.includes(v),
  horario: (v) => Object.hasOwn(HORARIOS, v)
};

const validarFiltros = (req, res, next) => {
  const malo = Object.keys(VALIDOS).find((nombre) => req.query[nombre] !== undefined && !VALIDOS[nombre](req.query[nombre]));
  next(malo ? badRequest('Un filtro de la consulta no es válido', 'INVALID_QUERY') : undefined);
};

/** Condiciones sobre la función `f`. Añade sus valores a `params` */
const showtimeFilters = ({ fecha, formato, idioma, horario }, params) => {
  let sql = '';
  if (fecha) sql += ` AND f.fecha = $${params.push(fecha)}`;
  if (formato) sql += ` AND f.formato = $${params.push(formato)}`;
  if (idioma) sql += ` AND f.idioma = $${params.push(idioma)}`;
  if (horario) sql += ` AND ${HORARIOS[horario]}`;
  return sql;
};

module.exports = { validarFiltros, showtimeFilters };
