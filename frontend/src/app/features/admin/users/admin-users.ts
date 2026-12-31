import { ChangeDetectionStrategy, Component, computed, inject, linkedSignal, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { concat, EMPTY, Observable } from 'rxjs';
import { catchError, tap } from 'rxjs/operators';

import { AuthSession, Role, ROLE_LABELS, User } from '../../../core/auth/auth-session';
import { openModal } from '../../../shared/modal';
import { Avatar } from '../../../shared/avatar/avatar';
import { Toaster } from '../../../shared/toast/toaster';
import { FavoritesApi } from '../../account/favorites-api';
import { HistoryApi } from '../../account/history-api';
import { UserApi } from '../../account/user-api';
import { historySummary } from './history-summary';
import { UserDetailsDialog } from './user-details-dialog/user-details-dialog';
import { UserEditDialog } from './user-edit-dialog/user-edit-dialog';
import { exportUserList, formatRegistration, saveUsersSummary, UserActivity, userTotals } from './user-reports';
import { Confirmer } from '../../../shared/confirm/confirmer';
import { Stat, StatCards } from '../catalog/stat-cards/stat-cards';

type SortKey = 'nombre' | 'email' | 'fechaRegistro' | 'role';

const HISTORY_LIMIT = 50;

/** Cuentas del cine: búsqueda, roles, activación y reportes */
@Component({
  selector: 'app-admin-users',
  templateUrl: './admin-users.html',
  styleUrls: ['./admin-users.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, Avatar, StatCards, UserDetailsDialog, UserEditDialog]
})
export class AdminUsers {
  private readonly confirmer = inject(Confirmer);
  private readonly session = inject(AuthSession);
  private readonly userApi = inject(UserApi);
  private readonly favoritesApi = inject(FavoritesApi);
  private readonly historyApi = inject(HistoryApi);
  private readonly toaster = inject(Toaster);

  /** Nadie puede cambiar su propia cuenta desde aquí */
  protected readonly currentUserId = this.session.user()?.id ?? 0;

  private readonly users = signal<User[]>([]);
  protected readonly activity = signal<UserActivity>({});
  protected readonly loading = signal(true);
  protected readonly loadFailed = signal(false);
  protected readonly processing = signal(false);
  protected readonly editing = signal<User | null>(null);
  protected readonly viewing = signal<User | null>(null);

  protected readonly searchTerm = signal('');
  protected readonly roleFilter = signal('');
  protected readonly statusFilter = signal('');
  protected readonly sortBy = signal<SortKey>('nombre');

  private readonly totals = computed(() => userTotals(this.users()));
  protected readonly stats = computed<Stat[]>(() => [
    { label: 'Usuarios', value: this.totals().total },
    { label: 'Activos', value: this.totals().active },
    { label: 'Administradores', value: this.totals().admins },
    { label: 'Nuevos en 30 días', value: this.totals().recent }
  ]);

  /** Los filtros puestos, escritos como salen en el PDF */
  protected readonly activeFilters = computed(() => {
    const filters: string[] = [];
    if (this.searchTerm().trim()) filters.push(`Búsqueda: "${this.searchTerm()}"`);
    if (this.roleFilter()) filters.push(`Rol: ${this.roleFilter()}`);
    if (this.statusFilter()) filters.push(`Estado: ${this.statusFilter() === 'true' ? 'Activos' : 'Inactivos'}`);
    return filters;
  });

  protected readonly filteredUsers = computed(() => {
    const term = this.searchTerm().trim() ? this.searchTerm().toLowerCase() : '';
    const role = this.roleFilter();
    const status = this.statusFilter();
    const sortBy = this.sortBy();

    return this.users()
      .filter((user) => !term || [user.nombre, user.email].some((text) => text.toLowerCase().includes(term)))
      .filter((user) => !role || user.role === role)
      .filter((user) => !status || user.isActive === (status === 'true'))
      .sort((a, b) =>
        sortBy === 'fechaRegistro'
          ? new Date(b.fechaRegistro ?? '').getTime() - new Date(a.fechaRegistro ?? '').getTime()
          : a[sortBy].localeCompare(b[sortBy])
      );
  });

  // La selección se vacía cuando cambia la lista que se está viendo
  protected readonly selection = linkedSignal<User[], number[]>({
    source: this.filteredUsers,
    computation: () => []
  });

  private readonly selectableIds = computed(() =>
    this.filteredUsers()
      .map((user) => user.id)
      .filter((id) => id !== this.currentUserId)
  );

  protected readonly allSelected = computed(
    () => this.selectableIds().length > 0 && this.selectableIds().every((id) => this.selection().includes(id))
  );

  protected readonly formatDate = formatRegistration;
  protected readonly roles = Object.entries(ROLE_LABELS) as [Role, string][];

  constructor() {
    this.load();
  }

  private load(): void {
    this.loading.set(true);
    this.loadFailed.set(false);

    this.userApi.getAll().subscribe({
      next: (users) => {
        this.users.set(users);
        this.loading.set(false);
        users.forEach((user) => this.loadActivity(user.id));
      },
      error: (error) => {
        console.error('Error al cargar usuarios:', error);
        this.toaster.showError('Error al cargar la lista de usuarios');
        this.users.set([]);
        this.loadFailed.set(true);
        this.loading.set(false);
      }
    });
  }

  private loadActivity(userId: number): void {
    const save = (field: 'favorites' | 'history', count: number) =>
      this.activity.update((activity) => ({
        ...activity,
        [userId]: { ...(activity[userId] ?? { favorites: 0, history: 0 }), [field]: count }
      }));

    this.favoritesApi.getByUser(userId).subscribe({
      next: (favorites) => save('favorites', favorites.length),
      error: (error) => {
        console.error(`Error cargando favoritas para usuario ${userId}:`, error);
        save('favorites', 0);
      }
    });
    this.historyApi.getByUser(userId, { limit: HISTORY_LIMIT }).subscribe({
      next: (history) => save('history', history.length),
      error: (error) => {
        console.error(`Error cargando historial para usuario ${userId}:`, error);
        save('history', 0);
      }
    });
  }

  protected refresh(): void {
    this.selection.set([]);
    this.activity.set({});
    this.load();
    this.toaster.showInfo('Actualizando lista de usuarios...');
  }

  protected clearFilters(): void {
    this.searchTerm.set('');
    this.roleFilter.set('');
    this.statusFilter.set('');
    this.sortBy.set('nombre');
  }

  protected daysSince(date: string): number {
    return Math.ceil(Math.abs(Date.now() - new Date(date).getTime()) / (1000 * 60 * 60 * 24));
  }

  protected async changeRole(user: User, event: Event): Promise<void> {
    const select = event.target as HTMLSelectElement;
    const role = select.value as Role;
    // Hasta que el servidor confirme, la lista muestra el rol que tiene
    select.value = user.role;
    if (role === user.role || user.id === this.currentUserId || this.processing()) return;

    const name = ROLE_LABELS[role].toLowerCase();
    if (await this.confirmer.confirm(`¿Cambiar el rol de ${user.nombre} a ${name}?`, 'Cambiar rol')) {
      this.applyChange(this.userApi.update(user.id, { role }), `Rol de ${user.nombre} cambiado a ${name}`);
    }
  }

  protected async toggleStatus(user: User): Promise<void> {
    if (user.id === this.currentUserId) {
      this.toaster.showWarning('No puedes desactivar tu propia cuenta');
      return;
    }
    if (this.processing()) return;

    const activate = !user.isActive;
    const confirmed = await this.confirmer.confirm(
      `¿${activate ? 'Activar' : 'Desactivar'} la cuenta de ${user.nombre}?`,
      activate ? 'Activar' : 'Desactivar',
      activate
        ? 'Podrá volver a iniciar sesión.'
        : 'Se cerrarán sus sesiones y no podrá entrar. Sus datos y sus compras se conservan, y puedes activarla de nuevo.'
    );

    if (confirmed) {
      this.applyChange(
        this.userApi.setStatus(user.id, activate),
        `Usuario ${user.nombre} ${activate ? 'activado' : 'desactivado'}`
      );
    }
  }

  /** Aplica en la lista lo que devuelve el servidor, o muestra por qué lo rechazó */
  private applyChange(request: Observable<User>, message: string): void {
    this.processing.set(true);
    request.subscribe({
      next: (user) => {
        this.replace(user);
        this.toaster.showSuccess(message);
        this.processing.set(false);
      },
      error: (error: Error) => {
        this.toaster.showError(error.message);
        this.processing.set(false);
      }
    });
  }

  protected replace(updated: User): void {
    this.users.update((users) => users.map((user) => (user.id === updated.id ? updated : user)));
  }

  protected edit(user: User): void {
    // Copia: así el formulario se reinicia aunque se abra dos veces la misma cuenta
    this.editing.set({ ...user });
    openModal('userEditModal');
  }

  protected showDetails(user: User): void {
    this.viewing.set(user);
    this.loadActivity(user.id);
    openModal('userDetailsModal');
  }

  protected showHistory(user: User): void {
    this.historyApi.getByUser(user.id, { limit: HISTORY_LIMIT }).subscribe({
      next: (history) => this.confirmer.tell(`Historial de ${user.nombre}`, ...historySummary(history)),
      error: (error) => {
        console.error(`Error al obtener historial para usuario ${user.id}:`, error);
        this.toaster.showError(`Error al cargar historial de ${user.nombre}`);
      }
    });
  }

  protected toggleSelection(userId: number): void {
    this.selection.update((ids) => (ids.includes(userId) ? ids.filter((id) => id !== userId) : [...ids, userId]));
  }

  protected toggleSelectAll(event: Event): void {
    this.selection.set((event.target as HTMLInputElement).checked ? this.selectableIds() : []);
  }

  protected async bulkChangeRole(role: User['role']): Promise<void> {
    const ids = this.selection();
    if (ids.length === 0) return;

    if (await this.confirmer.confirm(`¿Cambiar el rol de ${ids.length} usuario(s) a ${role}?`, 'Cambiar rol')) {
      this.changeMany(
        ids.map((id) => this.userApi.update(id, { role })),
        `cambiados a ${role}`
      );
    }
  }

  protected async bulkActivate(activate: boolean): Promise<void> {
    const ids = this.selection().filter((id) => this.users().find((user) => user.id === id)?.isActive !== activate);
    if (ids.length === 0) {
      this.toaster.showInfo(`Las cuentas seleccionadas ya están ${activate ? 'activas' : 'desactivadas'}`);
      return;
    }

    const action = activate ? 'Activar' : 'Desactivar';
    if (await this.confirmer.confirm(`¿${action} ${ids.length} usuario(s)?`, action)) {
      this.changeMany(
        ids.map((id) => this.userApi.setStatus(id, activate)),
        activate ? 'activados' : 'desactivados'
      );
    }
  }

  // Uno detrás de otro. Si alguno falla, los demás siguen y se muestra el motivo
  private changeMany(requests: Observable<User>[], outcome: string): void {
    this.processing.set(true);
    let changed = 0;
    const reasons = new Set<string>();

    concat(
      ...requests.map((request) =>
        request.pipe(
          tap((user) => {
            changed++;
            this.replace(user);
          }),
          catchError((error: Error) => {
            reasons.add(error.message);
            return EMPTY;
          })
        )
      )
    ).subscribe({
      complete: () => {
        if (changed) this.toaster.showSuccess(`${changed} usuario(s) ${outcome}`);
        reasons.forEach((reason) => this.toaster.showError(reason));
        this.selection.set([]);
        this.processing.set(false);
      }
    });
  }

  protected exportList(): void {
    this.generate(
      'Generando exportación de usuarios en PDF...',
      'Exportación de usuarios completada en PDF',
      'Error al generar la exportación PDF',
      1000,
      () => exportUserList(this.filteredUsers(), this.activity(), this.activeFilters(), this.authorName())
    );
  }

  protected exportSummary(): void {
    this.generate(
      'Generando reporte completo de usuarios...',
      'Reporte completo de usuarios generado en PDF',
      'Error al generar el reporte PDF',
      2000,
      () => saveUsersSummary(this.users(), this.activity(), this.authorName())
    );
  }

  private generate(start: string, done: string, failed: string, delay: number, write: () => void): void {
    this.processing.set(true);
    this.toaster.showInfo(start);

    setTimeout(() => {
      try {
        write();
        this.toaster.showSuccess(done);
      } catch (error) {
        console.error('Error generando PDF:', error);
        this.toaster.showError(failed);
      }
      this.processing.set(false);
    }, delay);
  }

  private authorName(): string {
    return this.session.user()?.nombre || 'Admin';
  }
}
