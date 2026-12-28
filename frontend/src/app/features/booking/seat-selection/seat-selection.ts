import { Pricing } from '../pricing';

import { Component, OnInit, ChangeDetectionStrategy, inject } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MovieApi, Pelicula } from '../../movies/movie-api';
import { ShowtimeApi, FuncionCine } from '../showtime-api';
import { CartStore } from '../cart-store';
import { Toaster } from '../../../shared/toast/toaster';
import { AuthSession } from '../../../core/auth/auth-session';
import { UserApi } from '../../account/user-api';
import { PosterTint } from '../../../shared/poster-tint';
import { SlicePipe, CurrencyPipe } from '@angular/common';

// Interface actualizada para asientos (coincide con la BD)
interface Seat {
  id: number;
  fila: string;
  numero: number;
  esVip: boolean;
  estaOcupado: boolean;
  estaDeshabilitado: boolean;
  precio: number;
  seatId: string;

  // Propiedades para el frontend
  isSelected?: boolean;
  isDisabled?: boolean;
}

@Component({
  selector: 'app-seat-selection',
  templateUrl: './seat-selection.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrls: ['./seat-selection.css'],
  imports: [PosterTint, RouterLink, SlicePipe, CurrencyPipe]
})
export class SeatSelection implements OnInit {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private movieService = inject(MovieApi);
  private functionService = inject(ShowtimeApi);
  private cartService = inject(CartStore);
  private toastService = inject(Toaster);
  authService = inject(AuthSession);
  private userService = inject(UserApi);
  private tarifasService = inject(Pricing);

  pelicula: Pelicula | null = null;
  peliculaId = -1;
  funcion: FuncionCine | null = null;
  funcionId = '';
  cantidad = 1;

  seats: Seat[] = [];
  selectedSeats: Seat[] = [];

  // Estados de carga
  cargando = true;
  errorConexion = false;

  ngOnInit(): void {
    this.cargarDatos();
  }

  cargarDatos(): void {
    this.cargando = true;
    this.errorConexion = false;

    // Obtener parámetros de la ruta
    this.peliculaId = Number(this.route.snapshot.paramMap.get('movieId'));
    this.funcionId = this.route.snapshot.paramMap.get('funcionId') || '';
    this.cantidad = Number(this.route.snapshot.paramMap.get('cantidad')) || 1;

    if (!this.peliculaId || !this.funcionId) {
      this.toastService.showError('Parámetros inválidos');
      this.router.navigate(['/movies']);
      return;
    }

    // Cargar película desde API
    this.movieService.getPeliculaById(this.peliculaId).subscribe({
      next: (pelicula) => {
        if (pelicula) {
          this.pelicula = pelicula;
          this.cargarFuncion();
        } else {
          console.error('Película no encontrada');
          this.toastService.showError('Película no encontrada');
          this.router.navigate(['/movies']);
        }
      },
      error: (error) => {
        console.error('Error al cargar película:', error);
        this.errorConexion = true;
        this.cargando = false;
        this.toastService.showError('Error al cargar la película');
      }
    });
  }

  private cargarFuncion(): void {
    this.functionService.getFunctionById(this.funcionId).subscribe({
      next: (funcion) => {
        if (funcion) {
          this.funcion = funcion;
          this.cargarAsientosReales();
        } else {
          console.error('Función no encontrada');
          this.toastService.showError('Función no encontrada');
          this.router.navigate(['/ticket-purchase', this.peliculaId]);
        }
      },
      error: (error) => {
        console.error('Error al cargar función:', error);
        this.errorConexion = true;
        this.cargando = false;
        this.toastService.showError('Error al cargar la función');
      }
    });
  }

  private cargarAsientosReales(): void {
    this.functionService.getSeatsForFunction(this.funcionId).subscribe({
      next: (seats) => {
        if (seats) {
          this.seats = seats.map((seat) => ({
            ...seat,
            isSelected: false,
            isDisabled: seat.estaDeshabilitado
          }));

          this.cargando = false;
        } else {
          console.error('No se pudieron cargar los asientos');
          this.toastService.showError('No se pudieron cargar los asientos');
          this.cargando = false;
        }
      },
      error: (error) => {
        console.error('Error al cargar asientos:', error);
        this.errorConexion = true;
        this.cargando = false;
        this.toastService.showError('Error al cargar los asientos');
      }
    });
  }

  // ==================== MANEJO DE ASIENTOS ====================

  toggleSeat(seat: Seat): void {
    if (seat.estaOcupado || seat.isDisabled) {
      this.toastService.showWarning('Este asiento no está disponible');
      return;
    }

    if (seat.isSelected) {
      // Deseleccionar asiento
      seat.isSelected = false;
      this.selectedSeats = this.selectedSeats.filter((s) => s.id !== seat.id);
    } else {
      // Verificar límite de cantidad
      if (this.selectedSeats.length >= this.cantidad) {
        this.toastService.showWarning(`Solo puedes seleccionar ${this.cantidad} asiento(s)`);
        return;
      }

      // Seleccionar asiento
      seat.isSelected = true;
      this.selectedSeats.push(seat);
    }
  }

  // ==================== UTILIDADES DE ASIENTOS ====================

  getUniqueRows(): string[] {
    const rows = [...new Set(this.seats.map((seat) => seat.fila))];
    return rows.sort();
  }

  getSeatsByRow(row: string): Seat[] {
    return this.seats.filter((seat) => seat.fila === row).sort((a, b) => a.numero - b.numero);
  }

  isSeatAvailable(seat: Seat): boolean {
    return !seat.estaOcupado && !seat.isDisabled && !seat.isSelected;
  }

  getSeatTooltip(seat: Seat): string {
    if (seat.isDisabled) return 'No disponible';
    if (seat.estaOcupado) return 'Ocupado';
    if (seat.isSelected) return 'Seleccionado - ' + this.functionService.formatPrice(seat.precio);
    if (seat.esVip) return `VIP - ${this.functionService.formatPrice(seat.precio)}`;
    return this.functionService.formatPrice(seat.precio);
  }

  // ==================== CÁLCULOS DE PRECIOS ====================

  //   Usar precio real de cada asiento
  getTotalPrice(): number {
    return this.selectedSeats.reduce((total, seat) => total + seat.precio, 0);
  }

  hasVipSeats(): boolean {
    return this.selectedSeats.some((seat) => seat.esVip);
  }

  getNormalSeats(): Seat[] {
    return this.selectedSeats.filter((seat) => !seat.esVip);
  }

  getVipSeats(): Seat[] {
    return this.selectedSeats.filter((seat) => seat.esVip);
  }

  // Precio VIP base (función x multiplicador de la configuración) - solo para mostrar
  getVipPrice(): number {
    return this.funcion ? this.tarifasService.precioVip(this.funcion.precio) : 0;
  }

  // ==================== ACCIONES ====================

  limpiarSeleccion(): void {
    this.selectedSeats.forEach((seat) => (seat.isSelected = false));
    this.selectedSeats = [];
    this.toastService.showInfo('Selección de asientos limpiada');
  }

  cancelar(): void {
    this.router.navigate(['/ticket-purchase', this.peliculaId]);
  }

  //   Enviar precios correctos al carrito
  confirmarSeleccion(): void {
    if (this.selectedSeats.length === 0) {
      this.toastService.showWarning('Debes seleccionar al menos un asiento');
      return;
    }

    if (this.selectedSeats.length !== this.cantidad) {
      this.toastService.showWarning(`Debes seleccionar exactamente ${this.cantidad} asiento(s)`);
      return;
    }

    if (!this.pelicula || !this.funcion) {
      this.toastService.showError('Error: Información de película o función no disponible');
      return;
    }

    // Agregar al historial
    this.agregarAlHistorial();

    //   Calcular precio promedio correcto
    const totalPrecio = this.getTotalPrice();
    const precioPromedio = totalPrecio / this.selectedSeats.length;

    //  CREAR ITEM CON PRECIOS CORRECTOS
    const itemParaCarrito = {
      tipo: 'pelicula',
      pelicula: this.pelicula,
      funcion: {
        ...this.funcion,
        //  USAR PRECIO PROMEDIO REAL CALCULADO DESDE LOS ASIENTOS
        precio: precioPromedio
      },
      cantidad: this.selectedSeats.length,
      //  INFORMACIÓN DETALLADA DE ASIENTOS
      asientosSeleccionados: this.selectedSeats.map((s) => s.seatId),
      asientosInfo: this.selectedSeats.map((s) => ({
        id: s.id,
        seatId: s.seatId,
        precio: s.precio,
        esVip: s.esVip
      })),
      //  PRECIO TOTAL REAL
      precioTotalReal: totalPrecio
    };

    this.cartService.addToCart(itemParaCarrito).subscribe({
      next: (exito) => {
        if (exito) {
          this.toastService.showSuccess(`¡${this.selectedSeats.length} asiento(s) agregado(s) al carrito!`);

          this.router.navigate(['/cart']);
        } else {
          this.toastService.showError('No se pudo agregar al carrito');
        }
      },
      error: (error) => {
        console.error('Error agregando al carrito:', error);
        this.toastService.showError('Error al agregar al carrito');
      }
    });
  }

  private agregarAlHistorial(): void {
    const currentUser = this.authService.getCurrentUser();
    if (currentUser && this.pelicula) {
      this.userService.addToHistory(currentUser.id, {
        peliculaId: this.peliculaId,
        titulo: this.pelicula.titulo,
        poster: this.pelicula.poster,
        genero: this.pelicula.genero,
        anio: this.pelicula.anio,
        fechaVista: new Date().toISOString(),
        tipoAccion: 'comprada'
      });
    }
  }

  // Métodos auxiliares
  formatearFecha(fecha: string): string {
    return this.functionService.formatDateForDisplay(fecha);
  }

  reintentarConexion(): void {
    this.toastService.showInfo('Reintentando conexión...');
    this.cargarDatos();
  }

  trackSeat(index: number, seat: Seat): string {
    return seat.id.toString();
  }

  getAsientosRestantes(): number {
    return this.cantidad - this.selectedSeats.length;
  }
}
