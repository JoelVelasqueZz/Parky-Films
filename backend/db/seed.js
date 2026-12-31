// Datos de prueba SOLO para desarrollo local. Uso: node db/seed.js  (lee backend/.env.localdb)
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env.localdb') });
const { Pool } = require('pg');
const bcrypt = require('bcryptjs');

// Credenciales de prueba locales (no usar en producción)
const USERS = [
  { nombre: 'Admin Local', email: 'admin@cine.local', password: 'Admin12345!', role: 'admin' },
  { nombre: 'Cliente Demo', email: 'cliente@cine.local', password: 'Cliente12345!', role: 'cliente' },
  { nombre: 'Empleado Demo', email: 'empleado@cine.local', password: 'Empleado12345!', role: 'empleado' },
];

const MOVIES = [
  ['Dune', 'dune', 'Ciencia ficción', 2021, '2h 35m', 8.0, 'Denis Villeneuve', 'assets/studios/warner.png'],
  ['Oppenheimer', 'oppenheimer', 'Drama', 2023, '3h 00m', 8.4, 'Christopher Nolan', 'assets/studios/universal.png'],
  ['Spider-Man', 'spiderman', 'Acción', 2021, '2h 28m', 8.2, 'Jon Watts', 'assets/studios/sony.png'],
  ['The Batman', 'batman', 'Acción', 2022, '2h 56m', 7.8, 'Matt Reeves', 'assets/studios/warner.png'],
  ['Barbie', 'barbie', 'Comedia', 2023, '1h 54m', 7.0, 'Greta Gerwig', 'assets/studios/warner.png'],
  ['Titanic', 'titanic', 'Romance', 1997, '3h 14m', 7.9, 'James Cameron', 'assets/studios/paramount.png'],
  ['Top Gun', 'topgun', 'Acción', 2022, '2h 11m', 8.3, 'Joseph Kosinski', 'assets/studios/paramount.png'],
  ['La La Land', 'lalaland', 'Musical', 2016, '2h 08m', 8.0, 'Damien Chazelle', 'assets/studios/lionsgate.png'],
  ['Scream', 'scream', 'Terror', 2022, '1h 54m', 6.3, 'Matt Bettinelli-Olpin', 'assets/studios/paramount.png'],
  ['Smile', 'smile', 'Terror', 2022, '1h 55m', 6.5, 'Parker Finn', 'assets/studios/paramount.png'],
  ['Elemental', 'elemental', 'Animación', 2023, '1h 49m', 7.0, 'Peter Sohn', 'assets/studios/disney.png'],
  ['Encanto', 'encanto', 'Animación', 2021, '1h 42m', 7.2, 'Jared Bush', 'assets/studios/disney.png'],
  ['Jurassic World', 'jurassic', 'Aventura', 2022, '2h 27m', 6.1, 'Colin Trevorrow', 'assets/studios/universal.png'],
  ['John Wick 4', 'johnwick4', 'Acción', 2023, '2h 49m', 7.7, 'Chad Stahelski', 'assets/studios/lionsgate.png'],
];
const SOON = [['Tron', 'tron', 'Ciencia ficción'], ['Venom', 'venom', 'Acción'], ['Flash', 'flash', 'Acción']];

const BAR = [
  ['Canguil clásico', 'palomitas-clasicas', 'Palomitas', 4.5, false, 'Recién reventado, con sal y mantequilla.'],
  ['Canguil dulce', 'palomitas-dulces', 'Palomitas', 5.0, false, 'Con caramelo crujiente.'],
  ['Nachos con queso', 'nachos', 'Snacks', 4.0, false, 'Tortillas de maíz con salsa de queso caliente.'],
  ['Hot dog', 'hotdog', 'Snacks', 3.5, false, 'Salchicha a la plancha con mostaza.'],
  ['Pretzel', 'pretzel', 'Snacks', 3.0, false, 'Horneado, con sal gruesa y dip de mostaza.'],
  ['Cola grande', 'refresco-cola', 'Bebidas', 3.0, false, 'Refresco de cola con hielo, 22 oz.'],
  ['Limonada grande', 'refresco-limon', 'Bebidas', 3.0, false, 'Limón fresco con hielo, 22 oz.'],
  ['Agua', 'agua', 'Bebidas', 1.5, false, 'Sin gas, 500 ml.'],
  ['Café', 'cafe', 'Bebidas', 2.0, false, 'Pasado al momento, 8 oz.'],
  ['Gomitas', 'gomitas', 'Dulces', 2.5, false, 'Seis sabores de fruta.'],
  ['Barra de chocolate', 'barra-chocolate', 'Dulces', 2.5, false, 'Cacao con leche, 50 g.'],
  ['Combo clásico', 'combo-clasico', 'Combos', 8.5, true, 'Un canguil, una bebida grande y un chocolate.'],
  ['Combo familiar', 'combo-familiar', 'Combos', 14.0, true, 'Canguil gigante, dos bebidas grandes, gomitas y chocolate.'],
];
const REWARDS = [
  ['Combo clásico', 'combopalomitas', 'bar', 300, 'producto', 'Un canguil, una bebida grande y un chocolate.'],
  ['Chocolate y gomitas', 'combodulces', 'bar', 200, 'producto', 'Una barra de chocolate y una funda de gomitas.'],
  ['Asiento VIP', 'vip', 'especial', 800, 'experiencia', 'Una entrada para la Sala VIP, el día que quieras.'],
];

(async () => {
  const pool = new Pool({
    host: process.env.DB_HOST || 'localhost', port: +(process.env.DB_PORT || 5442),
    user: process.env.DB_USER || 'postgres', password: process.env.DB_PASSWORD || undefined,
    database: process.env.DB_NAME || 'cine_local',
  });
  const q = (s, p) => pool.query(s, p);
  try {
    for (const u of USERS) {
      const hash = await bcrypt.hash(u.password, 12);
      const r = await q(`INSERT INTO usuarios (nombre,email,password_hash,role) VALUES ($1,$2,$3,$4)
        ON CONFLICT (email) WHERE is_active DO UPDATE SET password_hash=EXCLUDED.password_hash RETURNING id`, [u.nombre, u.email, hash, u.role]);
      await q(`INSERT INTO puntos_usuario (usuario_id,puntos_actuales,total_ganados) VALUES ($1,500,500) ON CONFLICT (usuario_id) DO NOTHING`, [r.rows[0].id]);
    }
    if ((await q('SELECT 1 FROM peliculas LIMIT 1')).rowCount === 0) {
      // Cuatro horarios en siete salas: ninguna función se cruza, ni con la película más larga
      const HORAS = ['11:00', '14:40', '18:20', '22:00'];
      const SALAS = [['Sala 1', '2D', 5.5], ['Sala 2', '3D', 6.5], ['Sala 3', '2D', 5.5], ['Sala 4', '2D', 5.5],
        ['Sala 5', '2D', 5.5], ['Sala IMAX', 'IMAX', 8], ['Sala Premium', '4DX', 8.5]];
      // Clasificaciones de ejemplo, no oficiales
      const CLASIFICACION = ['12+', '15+', '12+', '15+', 'TP', '12+', '12+', 'TP', '18+', '15+', 'TP', 'TP', '12+', '18+'];
      for (const [i, [t, f, g, a, d, r, dir, est]] of MOVIES.entries()) {
        // Las dos primeras salen como estreno de la semana
        const m = await q(`INSERT INTO peliculas (titulo,sinopsis,poster,fecha_estreno,estudio,genero,anio,duracion,rating,director,trailer,clasificacion)
          VALUES ($1,$2,$3,CASE WHEN $10 THEN CURRENT_DATE - 1 ELSE make_date($4,1,1) END,$5,$6,$4,$7,$8,$9,'',$11) RETURNING id`,
          [t, `Sinopsis de ${t} (dato de prueba).`, `assets/movies/${f}.png`, a, est, g, d, r, dir, i < 2, CLASIFICACION[i]]);
        for (let day = 0; day < 7; day++) for (const n of [i, i + MOVIES.length]) {
          const [sala, formato, precio] = SALAS[n % SALAS.length];
          await q(`INSERT INTO funciones_cine (pelicula_id,fecha,hora,sala,precio,formato,idioma,asientos_disponibles)
            VALUES ($1, CURRENT_DATE + $2::int, $3, $4, $5, $6, $7, 80)`,
            [m.rows[0].id, day, HORAS[Math.floor(n / SALAS.length)], sala, precio, formato, n % 3 === 0 ? 'subtitulada' : 'doblada']);
        }
      }
      for (const [t, f, g] of SOON)
        await q(`INSERT INTO proximos_estrenos (titulo,sinopsis,poster,fecha_estreno,estudio,genero,director,trailer,duracion,actores,clasificacion)
          VALUES ($1,$2,$3,CURRENT_DATE+45,'assets/studios/warner.png',$4,'Por confirmar','','2h 00m',ARRAY['Reparto por confirmar'],'12+')`, [t, `Próximamente: ${t}.`, `assets/movies/${f}.png`, g]);
    }
    if ((await q('SELECT 1 FROM productos_bar LIMIT 1')).rowCount === 0)
      for (const [n, f, c, p, combo, texto] of BAR)
        await q(`INSERT INTO productos_bar (nombre,descripcion,precio,categoria,imagen,es_combo) VALUES ($1,$2,$3,$4,$5,$6)`,
          [n, texto, p, c, `assets/bar/${f}.png`, combo]);
    if ((await q('SELECT 1 FROM recompensas LIMIT 1')).rowCount === 0)
      for (const [n, f, c, pts, tipo, texto] of REWARDS)
        await q(`INSERT INTO recompensas (nombre,descripcion,categoria,puntos_requeridos,imagen,tipo,valor,stock) VALUES ($1,$2,$3,$4,$5,$6,10,50)`,
          [n, texto, c, pts, `assets/recompensas/${f}.png`, tipo]);
    const c = await q(`SELECT (SELECT count(*) FROM usuarios) u,(SELECT count(*) FROM peliculas) p,(SELECT count(*) FROM funciones_cine) f,(SELECT count(*) FROM productos_bar) b,(SELECT count(*) FROM recompensas) r`);
    console.log('Seed OK:', c.rows[0]);
  } catch (e) { console.error('Seed ERROR:', e.message); process.exitCode = 1; } finally { await pool.end(); }
})();
