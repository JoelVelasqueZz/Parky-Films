import { Component,OnInit,ChangeDetectionStrategy } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Router } from '@angular/router';
import { Pelicula,MovieService } from '../../services/movie.service';
import { ViajaPosterDirective, PosterDirective } from '../../directives/poster.directive';
import { DecimalPipe } from '@angular/common';

@Component({
    selector: 'app-search',
    templateUrl: './search.component.html',
    changeDetection: ChangeDetectionStrategy.Eager,
    styleUrl: './search.component.css',
    imports: [RouterLink, ViajaPosterDirective, PosterDirective, DecimalPipe]
})
export class SearchComponent implements OnInit {
  peliculas: Pelicula[] = [];
  termino: string = '';
  
  // Propiedades para estado
  buscando = false;
  usingApi = true;
  errorBusqueda = false;

  constructor(
    private activatedRoute: ActivatedRoute,
    private router: Router,
    private movieService: MovieService //  Solo usar MovieService
  ) {}

  ngOnInit(): void {
    this.activatedRoute.params.subscribe(params => {
      this.termino = params['termino'];
      this.buscarPeliculas();
      this.scrollToTop();
    });
  }

  /**
   * Buscar películas usando MovieService (que ya maneja la API)
   */
  buscarPeliculas(): void {
  if (!this.termino.trim()) {
    this.peliculas = [];
    return;
  }

  this.buscando = true;
  this.errorBusqueda = false;

  // Usar el método actualizado de MovieService que ya maneja la API
  this.movieService.buscarPeliculas(this.termino).subscribe({
    next: (peliculas) => {
      this.peliculas = peliculas;
      this.buscando = false;
      this.usingApi = true;
      this.errorBusqueda = false;
      
      // Log para debugging
    },
    error: (error) => {
      console.error('Error en búsqueda desde BD:', error);
      
      // Manejar diferentes tipos de errores
      if (error.status === 0) {
        console.error('Error de conexión - servidor no disponible');
      } else if (error.status >= 500) {
        console.error('Error del servidor');
      } else {
        console.error('Error de búsqueda:', error.message);
      }
      
      this.peliculas = [];
      this.buscando = false;
      this.usingApi = false;
      this.errorBusqueda = true;
    }
  });
}
  
  /**
   * Ver película usando el ID correcto
   */
  verPelicula(pelicula: Pelicula) {
  // Usar el ID de la base de datos si existe, sino usar idx
  const movieId = pelicula.id || pelicula.idx;
  this.router.navigate(['/movie', movieId]);
}

  /**
   * Volver a buscar - enfocar input de búsqueda
   */
  volverABuscar() {
    const searchInput = document.querySelector('input[type="search"]') as HTMLInputElement;
    if (searchInput) {
      searchInput.focus();
      searchInput.select();
    }
  }

  /**
   * Scroll al inicio de la página
   */
  scrollToTop() {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
}