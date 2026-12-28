import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { SlicePipe } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';

import { AuthSession } from '../../../core/auth/auth-session';
import { apiError, errorMessage } from '../../../core/http/api-error';
import { ReportTheme, saveListReport, shorten } from '../../../shared/pdf-report';
import { Toaster } from '../../../shared/toast/toaster';
import { BarApi, BarProduct, BarProductData } from '../../bar/bar-api';
import { ConfirmDelete } from '../catalog/confirm-delete/confirm-delete';
import { Pagination } from '../catalog/pagination/pagination';
import { paging } from '../catalog/paging';
import { Stat, StatCards } from '../catalog/stat-cards/stat-cards';
import { BAR_CATEGORIES, categoryColor } from './bar-categories';
import { ProductDraft, ProductForm } from './product-form/product-form';

const REPORT_THEME: ReportTheme = {
  color: [255, 193, 7],
  ink: [0, 0, 0],
  tableColor: [255, 193, 7],
  section: 'Gestión del Bar',
  footer: 'Productos del Bar'
};

/** Productos del bar: búsqueda, alta, edición, disponibilidad y exportación */
@Component({
  selector: 'app-admin-bar',
  templateUrl: './admin-bar.html',
  styleUrls: ['../catalog/catalog.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ConfirmDelete, FormsModule, Pagination, ProductForm, SlicePipe, StatCards]
})
export class AdminBar {
  private readonly barApi = inject(BarApi);
  private readonly session = inject(AuthSession);
  private readonly toaster = inject(Toaster);
  private readonly router = inject(Router);

  private readonly products = signal<BarProduct[]>([]);
  protected readonly loading = signal(true);
  protected readonly busy = signal(false);
  /** Formulario abierto; sin él se ve la lista */
  protected readonly draft = signal<ProductDraft | null>(null);
  protected readonly serverErrors = signal<string[]>([]);
  protected readonly deleting = signal<BarProduct | null>(null);

  protected readonly searchTerm = signal('');
  protected readonly categoryFilter = signal('');
  protected readonly availabilityFilter = signal('');

  protected readonly categories = BAR_CATEGORIES;
  protected readonly categoryColor = categoryColor;

  protected readonly summary = computed(() => {
    const products = this.products();
    const available = products.filter((product) => product.disponible).length;
    return {
      total: products.length,
      available,
      unavailable: products.length - available,
      combos: products.filter((product) => product.esCombo).length
    };
  });

  protected readonly stats = computed<Stat[]>(() => {
    const { total, available, unavailable, combos } = this.summary();
    return [
      { label: 'Total Productos', value: total, icon: 'fas fa-cubes', style: 'bg-warning text-dark' },
      { label: 'Disponibles', value: available, icon: 'fas fa-check-circle', style: 'bg-success text-white' },
      { label: 'Combos', value: combos, icon: 'fas fa-gift', style: 'bg-danger text-white' },
      { label: 'No Disponibles', value: unavailable, icon: 'fas fa-times-circle', style: 'bg-secondary text-white' }
    ];
  });

  /** Los filtros puestos, escritos como salen en el PDF */
  protected readonly activeFilters = computed(() => {
    const filters: string[] = [];
    if (this.searchTerm()) filters.push(`Búsqueda: "${this.searchTerm()}"`);
    if (this.categoryFilter()) filters.push(`Categoría: ${this.categoryFilter()}`);
    if (this.availabilityFilter()) {
      filters.push(`Estado: ${this.availabilityFilter() === 'true' ? 'Disponibles' : 'No disponibles'}`);
    }
    return filters;
  });

  private readonly filtered = computed(() => {
    const term = this.searchTerm().trim() ? this.searchTerm().toLowerCase() : '';
    const category = this.categoryFilter().toLowerCase();
    const availability = this.availabilityFilter();

    return this.products().filter(
      (product) =>
        (!term ||
          [product.nombre, product.descripcion, product.categoria].some((text) => text.toLowerCase().includes(term))) &&
        (!category || product.categoria.toLowerCase() === category) &&
        (!availability || product.disponible === (availability === 'true'))
    );
  });

  protected readonly pager = paging(this.filtered);

  constructor() {
    this.load();
    inject(ActivatedRoute)
      .queryParams.pipe(takeUntilDestroyed())
      .subscribe((params) => {
        if (params['action'] !== 'add') return;
        setTimeout(() => {
          this.openForm(null);
          this.toaster.showSuccess('Formulario de agregar producto activado');
        }, 800);
      });
  }

  private load(): void {
    this.loading.set(true);
    this.barApi.getAll().subscribe({
      next: (products) => {
        this.products.set(products);
        this.loading.set(false);
      },
      error: (error) => {
        console.error('Error al cargar productos:', error);
        this.toaster.showError('Error al cargar los productos del bar');
        this.loading.set(false);
      }
    });
  }

  protected openForm(product: BarProduct | null): void {
    this.serverErrors.set([]);
    this.draft.set({ product });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  /** La dirección queda sin `action=add`, para que «Crear» del menú vuelva a funcionar */
  protected closeForm(): void {
    this.draft.set(null);
    this.router.navigate(['/admin/bar']);
  }

  protected clearFilters(): void {
    this.searchTerm.set('');
    this.categoryFilter.set('');
    this.availabilityFilter.set('');
    this.pager.page.set(1);
    this.toaster.showInfo('Filtros limpiados');
  }

  protected save(data: BarProductData): void {
    const editing = this.draft()?.product;
    const request = editing ? this.barApi.update(editing.id, data) : this.barApi.create(data);

    this.busy.set(true);
    this.serverErrors.set([]);
    request.subscribe({
      next: (product) => {
        this.busy.set(false);
        this.toaster.showSuccess(`Producto "${product.nombre}" ${editing ? 'actualizado' : 'creado'} exitosamente`);
        this.toaster.showSuccess(`Producto ${editing ? 'actualizado' : 'agregado'} exitosamente`);
        this.load();
        this.closeForm();
      },
      error: (error: HttpErrorResponse) => {
        this.busy.set(false);
        this.showSaveError(error, !!editing);
      }
    });
  }

  private showSaveError(error: HttpErrorResponse, editing: boolean): void {
    const action = editing ? 'actualizar' : 'crear';
    console.error(`Error al ${action} producto:`, error);
    this.toaster.showError(errorMessage(error, `Error al ${action} producto`));

    let detail = `Error al ${action} el producto`;
    if (editing && error.status === 404) detail = 'El producto que intentas actualizar no existe';
    else if (error.status === 401) detail = 'No tienes permisos para realizar esta acción';
    else if (error.status === 500) detail = 'Error interno del servidor';
    else if (error.status === 0) detail = 'No se puede conectar con el servidor';
    else if (error.status === 400) {
      const { fields } = apiError(error);
      if (fields) this.serverErrors.set(fields.map((field) => field.message));
      detail = fields ? 'Datos del formulario inválidos' : errorMessage(error, 'Datos del formulario inválidos');
    }
    this.toaster.showError(detail);
  }

  protected remove(): void {
    const product = this.deleting();
    if (!product || this.busy()) return;

    this.busy.set(true);
    setTimeout(() => {
      this.deleting.set(null);
      this.barApi.delete(product.id).subscribe({
        next: () => {
          this.busy.set(false);
          this.toaster.showSuccess('Producto eliminado exitosamente');
          this.toaster.showSuccess(`"${product.nombre}" eliminado exitosamente`);
          this.load();
        },
        error: (error) => {
          this.busy.set(false);
          this.toaster.showError(errorMessage(error, 'Error al eliminar producto'));
        }
      });
    }, 1000);
  }

  protected toggleAvailability(product: BarProduct): void {
    this.barApi.toggleAvailability(product.id).subscribe({
      next: ({ disponible }) => {
        this.toaster.showSuccess(`Producto marcado como ${disponible ? 'disponible' : 'no disponible'}`);
        this.load();
      },
      error: (error) => this.toaster.showError(errorMessage(error, 'Error al cambiar disponibilidad'))
    });
  }

  protected exportList(): void {
    this.busy.set(true);
    this.toaster.showInfo('Generando exportación de productos del bar en PDF...');

    setTimeout(() => {
      try {
        const products = this.filtered();
        saveListReport({
          theme: REPORT_THEME,
          title: 'EXPORTACIÓN DE PRODUCTOS DEL BAR',
          subtitle: `Lista de productos del bar - ${products.length} productos`,
          author: this.session.user()?.nombre || 'Admin',
          filters: this.activeFilters(),
          columns: [
            { title: '#', width: 15, centered: true },
            { title: 'Nombre', width: 45 },
            { title: 'Categoría', width: 25 },
            { title: 'Precio', width: 20, centered: true },
            { title: 'Es Combo', width: 20, centered: true },
            { title: 'Estado', width: 25, centered: true },
            { title: 'Descuento', width: 20, centered: true }
          ],
          rows: products.map((product, index) => [
            String(index + 1),
            shorten(product.nombre, 25),
            product.categoria,
            `$${product.precio.toFixed(2)}`,
            product.esCombo ? 'Sí' : 'No',
            product.disponible ? 'Disponible' : 'No disponible',
            product.descuento ? `$${product.descuento.toFixed(2)}` : 'N/A'
          ]),
          fileName: 'productos-bar-export'
        });
        this.toaster.showSuccess('Exportación de productos del bar completada en PDF');
      } catch (error) {
        console.error('Error generando exportación:', error);
        this.toaster.showError('Error al generar la exportación PDF');
      }
      this.busy.set(false);
    }, 1000);
  }
}
