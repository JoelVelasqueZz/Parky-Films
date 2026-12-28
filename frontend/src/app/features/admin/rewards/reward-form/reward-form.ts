import { ChangeDetectionStrategy, Component, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

import { closeModal, openModal } from '../../../../shared/modal';
import { Toaster } from '../../../../shared/toast/toaster';
import { Reward } from '../../../rewards/reward-api';
import { CATEGORIES, needsStock, needsValue, TYPES } from '../reward-options';

export interface RewardSubmission {
  /** null al crear una recompensa */
  id: number | null;
  data: Partial<Reward>;
}

const MODAL_ID = 'rewardFormModal';

const emptyReward = (): Partial<Reward> => ({
  nombre: '',
  descripcion: '',
  categoria: 'peliculas',
  tipo: 'descuento',
  puntosRequeridos: 0,
  valor: 0,
  stock: 0,
  limitePorUsuario: 1,
  validezDias: 30,
  imagenUrl: '',
  disponible: true
});

/** Ventana para crear o cambiar una recompensa */
@Component({
  selector: 'app-reward-form',
  templateUrl: './reward-form.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule]
})
export class RewardForm {
  private readonly toaster = inject(Toaster);

  readonly saving = input(false);
  readonly saved = output<RewardSubmission>();

  protected readonly rewardId = signal<number | null>(null);
  protected readonly reward = signal(emptyReward());
  protected readonly errors = signal<Record<string, string>>({});
  protected readonly imageStatus = signal<'loading' | 'ok' | 'error'>('loading');

  protected readonly categories = CATEGORIES;
  protected readonly types = TYPES;
  protected readonly needsStock = needsStock;
  protected readonly needsValue = needsValue;
  protected readonly imageExamples = [
    {
      url: 'https://via.placeholder.com/300x300/ffc107/000000?text=Recompensa',
      label: 'Placeholder',
      icon: 'fas fa-globe'
    },
    {
      url: 'https://images.unsplash.com/photo-1489599833388-c2c359e01be3?w=300&h=300&fit=crop',
      label: 'Regalo',
      icon: 'fas fa-gift'
    },
    {
      url: 'https://images.unsplash.com/photo-1616077167555-51f6bc516dfa?w=300&h=300&fit=crop',
      label: 'Ticket',
      icon: 'fas fa-ticket-alt'
    }
  ];

  open(reward: Reward | null): void {
    this.rewardId.set(reward?.id ?? null);
    this.reward.set(reward ? { ...reward } : emptyReward());
    this.errors.set({});
    this.imageStatus.set('loading');
    openModal(MODAL_ID);
  }

  close(): void {
    closeModal(MODAL_ID);
    // Vacía el formulario para que la vista previa vuelva a cargar la imagen la próxima vez
    this.reward.set(emptyReward());
  }

  protected setType(tipo: Reward['tipo']): void {
    this.reward.update((reward) => ({
      ...reward,
      tipo,
      stock: needsStock(tipo) ? (reward.stock ?? 0) : null,
      valor: needsValue(tipo) ? reward.valor : 0
    }));
  }

  protected useExample(imagenUrl: string): void {
    this.reward.update((reward) => ({ ...reward, imagenUrl }));
    this.imageStatus.set('loading');
  }

  protected save(): void {
    const reward = this.reward();
    const errors = validate(reward);
    this.errors.set(errors);

    if (Object.keys(errors).length) {
      this.toaster.showError('Por favor corrige los errores en el formulario');
      return;
    }
    this.saved.emit({ id: this.rewardId(), data: toData(reward) });
  }
}

function validate(reward: Partial<Reward>): Record<string, string> {
  const errors: Record<string, string> = {};

  if (!reward.nombre?.trim()) errors['nombre'] = 'El nombre es obligatorio';
  else if (reward.nombre.length < 3) errors['nombre'] = 'El nombre debe tener al menos 3 caracteres';

  if (!reward.descripcion?.trim()) errors['descripcion'] = 'La descripción es obligatoria';
  else if (reward.descripcion.length < 10) errors['descripcion'] = 'La descripción debe tener al menos 10 caracteres';

  if (!reward.puntosRequeridos || reward.puntosRequeridos <= 0) {
    errors['puntosRequeridos'] = 'Los puntos requeridos deben ser mayor a 0';
  }
  if (needsValue(reward.tipo) && (!reward.valor || reward.valor <= 0)) errors['valor'] = 'El valor debe ser mayor a 0';
  if (needsStock(reward.tipo) && (reward.stock === null || reward.stock === undefined || reward.stock < 0)) {
    errors['stock'] = 'El stock debe ser 0 o mayor';
  }

  if (!reward.imagenUrl?.trim()) errors['imagenUrl'] = 'La URL de la imagen es obligatoria';
  else if (!/^(https?:\/\/|assets\/)/.test(reward.imagenUrl)) {
    errors['imagenUrl'] = 'Debe ser una URL válida (http/https) o ruta local (assets/)';
  }
  return errors;
}

/** Los números llegan de los campos como texto y los tipos sin valor o sin stock no los llevan */
function toData(reward: Partial<Reward>): Partial<Reward> {
  return {
    nombre: reward.nombre?.trim(),
    descripcion: reward.descripcion?.trim(),
    categoria: reward.categoria,
    tipo: reward.tipo,
    puntosRequeridos: Number(reward.puntosRequeridos),
    imagenUrl: reward.imagenUrl?.trim(),
    disponible: reward.disponible !== false,
    limitePorUsuario: Number(reward.limitePorUsuario) || 1,
    validezDias: Number(reward.validezDias) || 30,
    valor: needsValue(reward.tipo) ? Number(reward.valor) || 0 : 0,
    stock: needsStock(reward.tipo) ? Number(reward.stock) || 0 : null
  };
}
