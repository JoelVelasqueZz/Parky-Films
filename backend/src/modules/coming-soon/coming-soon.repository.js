const { one, many } = require('../../shared/db');

// Campo de la API y columna donde se guarda
const COLUMNS = {
  titulo: 'titulo',
  sinopsis: 'sinopsis',
  poster: 'poster',
  fechaEstreno: 'fecha_estreno',
  estudio: 'estudio',
  genero: 'genero',
  director: 'director',
  trailer: 'trailer',
  duracion: 'duracion',
  actores: 'actores'
};
const FIELDS = Object.keys(COLUMNS);

const SELECT = `
  SELECT id, titulo, sinopsis, poster, fecha_estreno, estudio, genero, director, trailer, duracion, actores, activo, fecha_creacion
    FROM proximos_estrenos
   WHERE activo = true`;

const findAll = () => many(`${SELECT} ORDER BY fecha_estreno ASC`);

const findById = (id) => one(`${SELECT} AND id = $1`, [id]);

const search = (term) =>
  many(
    `${SELECT}
       AND (LOWER(titulo) LIKE LOWER($1) OR LOWER(director) LIKE LOWER($1)
            OR LOWER(genero) LIKE LOWER($1) OR LOWER(sinopsis) LIKE LOWER($1))
     ORDER BY fecha_estreno ASC`,
    [`%${term}%`]
  );

const create = ({ actores = [], ...estreno }) =>
  one(
    `INSERT INTO proximos_estrenos (${Object.values(COLUMNS).join(', ')}, activo)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, true)
     RETURNING *`,
    FIELDS.map((field) => (field === 'actores' ? actores : estreno[field]))
  );

/** Cambia solo los campos que llegan */
const update = (id, estreno) => {
  const changed = FIELDS.filter((field) => estreno[field] !== undefined);
  return one(
    `UPDATE proximos_estrenos
        SET ${changed.map((field, i) => `${COLUMNS[field]} = $${i + 1}`).join(', ')}
      WHERE id = $${changed.length + 1} AND activo = true
      RETURNING *`,
    [...changed.map((field) => estreno[field]), id]
  );
};

/** El estreno no se borra: queda inactivo */
const remove = (id) =>
  one('UPDATE proximos_estrenos SET activo = false WHERE id = $1 AND activo = true RETURNING id, titulo', [id]);

module.exports = { FIELDS, findAll, findById, search, create, update, remove };
