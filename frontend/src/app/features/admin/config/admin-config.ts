import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

import { errorMessage } from '../../../core/http/api-error';
import { Toaster } from '../../../shared/toast/toaster';
import { PurchaseRates, PurchaseSimulator } from './purchase-simulator/purchase-simulator';
import { SETTING_GROUPS, SETTING_META, SettingMeta, SystemSetting } from './settings';
import { SettingsApi } from './settings-api';
import { saveSettingsReport } from './settings-report';

/** Un ajuste con lo que se está escribiendo en él */
interface SettingRow {
  setting: SystemSetting;
  meta: SettingMeta;
  value: string;
  modified: boolean;
  error: string;
  canReset: boolean;
}

/** Precios, puntos y umbrales de alerta que usa toda la aplicación */
@Component({
  selector: 'app-admin-config',
  templateUrl: './admin-config.html',
  styleUrls: ['./admin-config.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, PurchaseSimulator]
})
export class AdminConfig {
  private readonly settingsApi = inject(SettingsApi);
  private readonly toaster = inject(Toaster);

  private readonly settings = signal<SystemSetting[]>([]);
  protected readonly loading = signal(true);
  /** Valores escritos y aún sin guardar, por clave */
  private readonly drafts = signal<Record<string, string>>({});
  protected readonly saving = signal<Record<string, boolean>>({});
  protected readonly subtotal = signal(20);

  /** Todos los ajustes que se pueden editar aquí */
  private readonly rows = computed<SettingRow[]>(() =>
    this.settings()
      .filter((setting) => SETTING_META[setting.clave])
      .map((setting) => toRow(setting, this.drafts()[setting.clave]))
  );

  protected readonly groups = computed(() =>
    SETTING_GROUPS.map((group) => ({
      ...group,
      rows: this.rows().filter((row) => row.meta.group === group.id)
    })).filter((group) => group.rows.length > 0)
  );

  protected readonly modifiedCount = computed(() => this.rows().filter((row) => row.modified).length);
  protected readonly hasErrors = computed(() => this.rows().some((row) => !!row.error));

  protected readonly rates = computed<PurchaseRates>(() => {
    const value = (clave: string, fallback: number) => {
      const setting = this.settings().find((item) => item.clave === clave);
      const number = setting ? Number(this.drafts()[clave] ?? setting.valor) : NaN;
      return isFinite(number) && number >= 0 ? number : fallback;
    };

    return {
      servicePercent: value('cargo_servicio_porcentaje', 5),
      taxPercent: value('impuesto_porcentaje', 8),
      pointsPerDollar: value('puntos_por_dolar', 1),
      ticketPrice: value('precio_entrada_base', 8.5),
      vipMultiplier: value('precio_vip_multiplicador', 1.5)
    };
  });

  constructor() {
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.settingsApi.getAll().subscribe({
      next: (settings) => {
        this.settings.set(settings);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.toaster.showError('No se pudo cargar la configuración. Revisa que el servidor esté activo.');
      }
    });
  }

  protected edit(clave: string, value: string | number | null): void {
    this.drafts.update((drafts) => ({ ...drafts, [clave]: String(value ?? '') }));
  }

  protected discard(clave: string): void {
    this.drafts.update((drafts) => Object.fromEntries(Object.entries(drafts).filter(([key]) => key !== clave)));
  }

  protected discardAll(): void {
    this.drafts.set({});
  }

  protected save(row: SettingRow): void {
    if (!row.modified || row.error) return;
    const { clave } = row.setting;

    this.saving.update((saving) => ({ ...saving, [clave]: true }));
    this.settingsApi.update(clave, row.value.trim()).subscribe({
      next: ({ setting, updatedSeats }) => {
        this.settings.update((settings) => settings.map((item) => (item.clave === clave ? setting : item)));
        this.discard(clave);
        this.saving.update((saving) => ({ ...saving, [clave]: false }));
        const seats = updatedSeats ? ` Se actualizaron ${updatedSeats} asientos VIP libres.` : '';
        this.toaster.showSuccess(`${row.meta.label} guardado.${seats}`);
      },
      error: (error) => {
        this.saving.update((saving) => ({ ...saving, [clave]: false }));
        this.toaster.showError(errorMessage(error, 'No se pudo guardar el cambio'));
      }
    });
  }

  protected saveAll(): void {
    this.rows()
      .filter((row) => row.modified && !row.error)
      .forEach((row) => this.save(row));
  }

  protected exportPdf(): void {
    try {
      saveSettingsReport(this.settings());
      this.toaster.showSuccess('Configuracion exportada a PDF exitosamente');
    } catch (error) {
      console.error('Error al generar PDF de configuracion:', error);
      this.toaster.showError('Error al generar el reporte PDF');
    }
  }
}

function toRow(setting: SystemSetting, draft: string | undefined): SettingRow {
  const meta = SETTING_META[setting.clave];
  const value = draft ?? setting.valor;
  const modified = draft !== undefined && draft.trim() !== setting.valor;

  return {
    setting,
    meta,
    value,
    modified,
    error: modified ? validate(value.trim(), setting.tipo, meta) : '',
    canReset: !modified && meta.fallback !== undefined && Number(value) !== Number(meta.fallback)
  };
}

/** Por qué no se puede guardar un valor, o cadena vacía si es válido */
function validate(value: string, type: SystemSetting['tipo'], { min, max }: SettingMeta): string {
  if (type === 'boolean') {
    return ['true', 'false'].includes(value.toLowerCase()) ? '' : 'Debe ser true o false';
  }
  if (type === 'string') return value ? '' : 'No puede estar vacío';
  if (type !== 'number') return '';

  const number = Number(value);
  if (value === '' || isNaN(number)) return 'Escribe un número';
  if (number < 0) return 'No puede ser negativo';
  if (min !== undefined && number < min) return `El mínimo es ${min}`;
  if (max !== undefined && number > max) return `El máximo es ${max}`;
  return '';
}
