/** Los informes en PDF: cuántas páginas ocupan */
const pdf = require('../modules/reports/reports.pdf');

const paginas = (archivo) => archivo.toString('latin1').match(/\/Type \/Page\b/g).length;
const lista = (n, fila) => Array.from({ length: n }, (_, i) => fila(i));
const pelicula = (i) => ({ titulo: `Película ${i} con un título que no cabe en su columna`, genero: 'Ciencia ficción', rating: 8 });
const producto = (i) => ({ nombre: `Producto ${i}`, categoria: 'Snacks', precio: 4 });
const usuario = (i) => ({ nombre: `Persona ${i}`, email: `persona-con-correo-largo-${i}@cine.test`, categoriaCliente: 'Nuevo' });

describe('Informes en PDF', () => {
  test('el ejecutivo cabe en una página, sin dejar otra casi vacía', async () => {
    const archivo = await pdf.generateReporteEjecutivoPDF({
      ventas: { resumen: {} },
      peliculas: { peliculas: lista(5, pelicula) },
      bar: { productos: lista(5, producto) },
      usuarios: { usuarios: lista(5, usuario) }
    });
    expect(paginas(archivo)).toBe(1);
  });

  test('sin datos cabe en una página, con su pie', async () => {
    expect(paginas(await pdf.generateVentasReportPDF({ periodo: { desde: '2026-12-01', hasta: '2026-12-31' } }))).toBe(1);
  });

  test('una tabla larga sigue en la página siguiente', async () => {
    const ventasPorDia = lista(90, () => ({ fecha: '2026-12-01', totalOrdenes: 1 }));
    expect(paginas(await pdf.generateVentasReportPDF({ ventasPorDia }))).toBe(3);
  });
});
