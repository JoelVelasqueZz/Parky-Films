/** Clasificaciones oficiales (ICCA), formatos de sala e idiomas, con su explicación para web y app */
const CLASIFICACIONES = [
  { id: 'TP', nombre: 'Todo público', explicacion: 'Apta para cualquier edad.' },
  { id: '0-6', nombre: 'De 0 a 6 años', explicacion: 'Pensada para niñas y niños de hasta 6 años.' },
  { id: '6-12', nombre: 'De 6 a 12 años', explicacion: 'Pensada para niñas y niños de 6 a 12 años.' },
  {
    id: 'S12',
    nombre: 'Con supervisión hasta los 12',
    explicacion: 'Puede tener contenido no adecuado para menores de 12: conviene que les acompañe una persona adulta.'
  },
  { id: '12+', nombre: 'Desde 12 años', explicacion: 'Recomendada a partir de los 12 años.' },
  { id: '15+', nombre: 'Desde 15 años', explicacion: 'Para mayores de 15 años. En la entrada se puede pedir cédula o carné.' },
  { id: '18+', nombre: 'Solo adultos', explicacion: 'Para mayores de 18 años. En la entrada se pide cédula.' }
];

const FORMATOS = [
  { id: '2D', nombre: '2D', explicacion: 'La proyección de siempre, sin lentes.' },
  { id: '3D', nombre: '3D', explicacion: 'Imagen con profundidad. Se ve con lentes 3D.' },
  { id: 'IMAX', nombre: 'IMAX', explicacion: 'Pantalla mucho más grande y alta, con imagen y sonido más intensos.' },
  { id: '4DX', nombre: '4DX', explicacion: 'Las butacas se mueven y hay efectos como viento o agua al ritmo de la película.' },
  { id: 'ScreenX', nombre: 'ScreenX', explicacion: 'La imagen continúa en las paredes laterales y te envuelve.' }
];

const IDIOMAS = [
  { id: 'doblada', nombre: 'Doblada', explicacion: 'Con voces en español.' },
  { id: 'subtitulada', nombre: 'Subtitulada', explicacion: 'En su idioma, con subtítulos en español.' },
  { id: 'original', nombre: 'Original', explicacion: 'En su idioma original, sin subtítulos.' }
];

const ids = (lista) => lista.map((item) => item.id);

module.exports = {
  CLASIFICACIONES,
  FORMATOS,
  IDIOMAS,
  IDS_CLASIFICACION: ids(CLASIFICACIONES),
  IDS_IDIOMA: ids(IDIOMAS),
  SOLO_ADULTOS: ['15+', '18+']
};
