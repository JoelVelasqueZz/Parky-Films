-- Solo desarrollo local: la base original solo tiene funciones de 2025 (ya pasadas).
-- Agrega 2 funciones diarias a las primeras 14 películas sin funciones, en horarios que no se cruzan. Idempotente.
WITH sin_funciones AS (
  SELECT p.id, (row_number() OVER (ORDER BY p.id) - 1)::int AS n
    FROM peliculas p
   WHERE p.activo AND NOT EXISTS (SELECT 1 FROM funciones_cine f WHERE f.pelicula_id = p.id AND f.fecha >= CURRENT_DATE)
),
salas(i, sala, precio, formato) AS (VALUES
  (0, 'Sala 1', 5.50, '2D'), (1, 'Sala 2', 6.50, '3D'), (2, 'Sala 3', 5.50, '2D'), (3, 'Sala 4', 5.50, '2D'),
  (4, 'Sala 5', 5.50, '2D'), (5, 'Sala IMAX', 8.00, 'IMAX'), (6, 'Sala Premium', 8.50, '4DX')),
horas(i, hora) AS (VALUES (0, '11:00'::time), (1, '14:40'::time), (2, '18:20'::time), (3, '22:00'::time))
INSERT INTO funciones_cine (pelicula_id, fecha, hora, sala, precio, formato, asientos_disponibles, activo)
SELECT m.id, CURRENT_DATE + d, h.hora, s.sala, s.precio, s.formato, 80, true
  FROM sin_funciones m
 CROSS JOIN generate_series(0, 6) AS d
 CROSS JOIN (VALUES (0), (14)) AS turno(extra)
  JOIN salas s ON s.i = (m.n + turno.extra) % 7
  JOIN horas h ON h.i = (m.n + turno.extra) / 7
 WHERE m.n < 14
   AND NOT EXISTS (SELECT 1 FROM funciones_cine f
                    WHERE f.activo AND f.fecha = CURRENT_DATE + d AND f.sala = s.sala AND f.hora = h.hora);
