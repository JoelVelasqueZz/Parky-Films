import { ChangeDetectionStrategy, Component, inject, input, linkedSignal, output } from '@angular/core';
import { FormsModule } from '@angular/forms';

import { Toaster } from '../../../../shared/toast/toaster';
import { BarApi, BarProduct, BarProductData } from '../../../bar/bar-api';
import { ImageExample, ImageField } from '../../catalog/image-field/image-field';
import { BAR_CATEGORIES } from '../bar-categories';

/** Lo que se está editando: `product` es null al crear un producto */
export interface ProductDraft {
  product: BarProduct | null;
}

/** Los campos del formulario, con las listas siempre presentes */
type ProductFields = BarProductData & Required<Pick<BarProductData, 'tamanos' | 'extras' | 'comboItems'>>;

function fieldsOf(product: BarProduct | null): ProductFields {
  return {
    nombre: product?.nombre ?? '',
    descripcion: product?.descripcion ?? '',
    precio: product?.precio ?? 0,
    categoria: product?.categoria ?? '',
    imagen: product?.imagen ?? '',
    disponible: product?.disponible ?? true,
    esCombo: product?.esCombo ?? false,
    descuento: product ? product.descuento : 0,
    tamanos: product?.tamanos?.map(({ nombre, precio }) => ({ nombre, precio })) ?? [],
    extras: product?.extras?.map(({ nombre, precio }) => ({ nombre, precio })) ?? [],
    comboItems: product?.comboItems?.map(({ itemNombre }) => ({ itemNombre })) ?? []
  };
}

/** Lo que se envía: textos sin espacios sobrantes y sin filas a medio llenar */
function toData(fields: ProductFields): BarProductData {
  const image = fields.imagen?.trim();
  const discount = Number(fields.descuento);
  const priced = (options: ProductFields['tamanos']) =>
    options
      .filter((option) => option.nombre?.trim() && option.precio >= 0)
      .map((option) => ({ nombre: option.nombre.trim(), precio: Number(option.precio) }));

  return {
    nombre: fields.nombre.trim(),
    descripcion: fields.descripcion.trim(),
    precio: Number(fields.precio) || 0,
    categoria: fields.categoria.trim(),
    disponible: fields.disponible !== false,
    esCombo: Boolean(fields.esCombo),
    ...(image ? { imagen: image } : {}),
    ...(fields.esCombo && fields.descuento !== undefined && discount >= 0 ? { descuento: discount } : {}),
    tamanos: priced(fields.tamanos),
    extras: priced(fields.extras),
    comboItems: fields.comboItems
      .filter((item) => item.itemNombre?.trim())
      .map((item) => ({ itemNombre: item.itemNombre.trim() }))
  };
}

/** Alta y edición de un producto del bar */
@Component({
  selector: 'app-product-form',
  templateUrl: './product-form.html',
  styleUrls: ['./product-form.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, ImageField]
})
export class ProductForm {
  private readonly barApi = inject(BarApi);
  private readonly toaster = inject(Toaster);

  readonly draft = input.required<ProductDraft>();
  readonly busy = input(false);
  /** Lo que el servidor rechazó, campo por campo */
  readonly serverErrors = input<string[]>([]);
  readonly saved = output<BarProductData>();
  readonly closed = output<void>();

  protected readonly product = linkedSignal(() => fieldsOf(this.draft().product));
  protected readonly errors = linkedSignal(() => this.serverErrors());

  protected readonly categories = BAR_CATEGORIES;
  protected readonly imageExamples: ImageExample[] = [
    { url: 'assets/bar/coca-cola-grande.png', label: 'Bebida Local', icon: 'fas fa-folder' },
    { url: 'assets/bar/palomitas-clasicas.png', label: 'Snack Local', icon: 'fas fa-folder' },
    {
      url: 'https://via.placeholder.com/300x300/ffc107/000000?text=Producto+Bar',
      label: 'URL Externa',
      icon: 'fas fa-globe'
    },
    {
      url: 'https://images.unsplash.com/photo-1585936650265-c85cf2d04c95?w=300&h=300&fit=crop',
      label: 'Ejemplo Bebida',
      icon: 'fas fa-cocktail'
    }
  ];

  protected setImage(imagen: string): void {
    this.product.update((product) => ({ ...product, imagen }));
  }

  protected addOption(list: 'tamanos' | 'extras'): void {
    this.product.update((product) => ({ ...product, [list]: [...product[list], { nombre: '', precio: 0 }] }));
  }

  protected addComboItem(): void {
    this.product.update((product) => ({ ...product, comboItems: [...product.comboItems, { itemNombre: '' }] }));
  }

  protected removeItem(list: 'tamanos' | 'extras' | 'comboItems', index: number): void {
    this.product.update((product) => ({
      ...product,
      [list]: product[list].filter((_, position) => position !== index)
    }));
  }

  protected save(): void {
    const { valid, errors } = this.barApi.validate(this.product() as Partial<BarProduct>);
    this.errors.set(errors);

    if (!valid) {
      this.toaster.showError('Por favor corrige los errores en el formulario');
      return;
    }
    this.saved.emit(toData(this.product()));
  }
}
