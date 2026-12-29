const { one, many, transaction } = require('../../shared/db');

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
  actores: 'actores',
  duracionMinutos: 'duracion_minutos',
  clasificacion: 'clasificacion'
};
const FIELDS = Object.keys(COLUMNS);

const SELECT = `
  SELECT id, titulo, sinopsis, poster, fecha_estreno, estudio, genero, director, trailer, duracion, actores, activo, fecha_creacion,
         duracion_minutos, clasificacion, pelicula_id,
         EXISTS (SELECT 1 FROM funciones_cine f
                  WHERE f.pelicula_id = e.pelicula_id AND f.activo AND f.estado = 'programada'
                    AND f.fecha + f.hora > LOCALTIMESTAMP) AS preventa
    FROM proximos_estrenos e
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
     VALUES (${FIELDS.map((_, i) => `$${i + 1}`).join(', ')}, true)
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

/** La película que permite programar funciones de un estreno. Repetirlo devuelve la misma */
const openPresale = (id) =>
  transaction(async (db) => {
    const estreno = await one(`${SELECT} AND id = $1 FOR UPDATE OF e`, [id], db);
    if (!estreno) return undefined;
    const movie =
      (await one('SELECT * FROM peliculas WHERE activo AND (id = $1 OR titulo = $2)', [estreno.peliculaId, estreno.titulo], db)) ??
      (await one(
        `INSERT INTO peliculas (titulo, sinopsis, poster, fecha_estreno, estudio, genero, anio, duracion, director, trailer,
                                duracion_minutos, clasificacion, activo)
         SELECT titulo, COALESCE(sinopsis, ''), poster, fecha_estreno, estudio, genero, EXTRACT(YEAR FROM fecha_estreno)::int,
                duracion, director, trailer, duracion_minutos, clasificacion, true
           FROM proximos_estrenos WHERE id = $1
         RETURNING *`,
        [id],
        db
      ));
    await db.query('UPDATE proximos_estrenos SET pelicula_id = $2 WHERE id = $1', [id, movie.id]);
    return movie;
  });

module.exports = { FIELDS, findAll, findById, search, create, update, remove, openPresale };
