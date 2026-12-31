import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map } from 'rxjs';

import { AuthSession, ROLE_LABELS } from '../../../core/auth/auth-session';
import { Toaster } from '../../../shared/toast/toaster';
import { MyTickets } from '../../booking/my-tickets/my-tickets';
import { Pricing } from '../../booking/pricing';
import { TicketStore } from '../../booking/ticket-store';
import { PointsApi, UserPointsResponse } from '../../rewards/points-api';
import { FavoritesApi } from '../favorites-api';
import { HistoryApi, UserStats } from '../history-api';
import { UserApi } from '../user-api';
import { LevelCard } from './level-card/level-card';
import { MyComments } from './my-comments/my-comments';
import { PasswordForm } from './password-form/password-form';
import { PaymentData } from './payment-data/payment-data';
import { PersonalData } from './personal-data/personal-data';
import { PrivacySettings } from './privacy-settings/privacy-settings';
import { TasteSettings } from './taste-settings/taste-settings';

const AVATAR_COLORS = ['4CAF50', '2196F3', 'FF9800', '9C27B0', 'F44336', '00BCD4'];
/** Lo que cuestan las recompensas más comunes, para mostrar cuánto falta */
const REWARD_STEPS = [200, 300, 450, 650, 850];

const TABS = [
  { id: 'info', label: 'Información personal' },
  { id: 'pagos', label: 'Tarjetas y facturación' },
  { id: 'puntos', label: 'Puntos' },
  { id: 'comentarios', label: 'Mis comentarios' },
  { id: 'estadisticas', label: 'Estadísticas' },
  { id: 'privacidad', label: 'Privacidad' }
];
const TICKETS_TAB = { id: 'entradas', label: 'Tus entradas' };

@Component({
  selector: 'app-profile',
  templateUrl: './profile.html',
  styleUrls: ['./panel.css', './profile.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    LevelCard,
    FormsModule,
    RouterLink,
    MyComments,
    MyTickets,
    PasswordForm,
    PaymentData,
    PersonalData,
    PrivacySettings,
    TasteSettings
  ]
})
export class Profile implements OnInit {
  private userApi = inject(UserApi);
  private historyApi = inject(HistoryApi);
  private favoritesApi = inject(FavoritesApi);
  private pointsApi = inject(PointsApi);
  private pricing = inject(Pricing);
  private toaster = inject(Toaster);
  private tickets = inject(TicketStore);
  protected readonly auth = inject(AuthSession);

  private readonly asked = toSignal(inject(ActivatedRoute).queryParamMap.pipe(map((params) => params.get('seccion'))));
  /** «Tus entradas» existe solo mientras hay una función próxima. Al llegar a ella, espera a saberlo */
  protected readonly tabs = computed(() => {
    const waiting = this.asked() === TICKETS_TAB.id && this.tickets.state() !== 'ready';
    return this.tickets.next() || waiting ? [TICKETS_TAB, ...TABS] : TABS;
  });
  /** La sección que pide la dirección, o los datos si no está disponible */
  protected readonly section = computed(() => this.tabs().find((tab) => tab.id === this.asked())?.id ?? 'info');

  protected readonly user = this.auth.user;
  protected readonly roleLabel = computed(() => ROLE_LABELS[this.user()?.role ?? 'cliente']);
  protected readonly stats = signal<UserStats | null>(null);
  protected readonly favoritesCount = signal(0);

  private readonly balance = signal<UserPointsResponse | null>(null);
  protected readonly points = computed(() => this.balance()?.puntosActuales ?? 0);
  protected readonly earned = computed(() => this.balance()?.totalGanados || 0);
  protected readonly spent = computed(() => this.balance()?.totalUsados || 0);
  protected readonly nextReward = computed(() => REWARD_STEPS.find((step) => step > this.points()) ?? 1000);
  protected readonly progress = computed(() => Math.round((this.points() / this.nextReward()) * 100));

  protected readonly editing = signal(false);
  protected readonly saving = signal(false);
  protected readonly showAvatars = signal(false);
  protected readonly name = signal('');
  protected readonly email = signal('');
  protected readonly avatar = signal('');
  protected readonly currentPassword = signal('');
  /** Cambiar el correo pide la contraseña actual: con él se puede recuperar la cuenta */
  protected readonly emailChanged = computed(
    () => this.email().trim().toLowerCase() !== this.user()?.email.toLowerCase()
  );
  protected readonly avatarOptions = computed(() => {
    const name = encodeURIComponent(this.user()?.nombre || 'Usuario');
    return AVATAR_COLORS.map(
      (color) => `https://ui-avatars.com/api/?name=${name}&background=${color}&color=fff&size=128`
    );
  });

  ngOnInit(): void {
    const user = this.user();
    if (!user) return;

    this.historyApi.getStats(user.id).subscribe((stats) => this.stats.set(stats));
    this.favoritesApi.getMine().subscribe((favorites) => this.favoritesCount.set(favorites.length));
    this.loadBalance();
    this.pointsApi.giveWelcomePoints().subscribe();
  }

  protected loadBalance(): void {
    this.pointsApi.getUserPoints().subscribe((balance) => this.balance.set(balance));
  }

  protected toggleEdit(): void {
    this.editing.update((editing) => !editing);
    this.showAvatars.set(false);

    const user = this.user();
    if (this.editing() && user) {
      this.name.set(user.nombre || '');
      this.email.set(user.email || '');
      this.avatar.set(user.avatar || '');
      this.currentPassword.set('');
    }
  }

  protected chooseAvatar(url: string): void {
    this.avatar.set(url);
    this.showAvatars.set(false);
  }

  protected save(): void {
    const user = this.user();
    if (!user) return;

    const problem = this.problem();
    if (problem) {
      this.toaster.showWarning(problem);
      return;
    }

    this.saving.set(true);
    const changes = { nombre: this.name(), email: this.email(), avatar: this.avatar() };
    this.userApi
      .update(user.id, this.emailChanged() ? { ...changes, passwordActual: this.currentPassword() } : changes)
      .subscribe({
        next: ({ nombre, email, avatar }) => {
          this.auth.updateUser({ nombre, email, avatar });
          this.toaster.showSuccess('Perfil actualizado correctamente');
          this.editing.set(false);
          this.saving.set(false);
        },
        error: (error: Error) => {
          this.toaster.showError(error.message);
          this.saving.set(false);
        }
      });
  }

  private problem(): string | null {
    if (!this.name().trim()) return 'El nombre es requerido';
    if (!this.email().trim()) return 'El email es requerido';
    if (this.emailChanged() && !this.currentPassword()) return 'Escribe tu contraseña actual para cambiar el correo';
    return null;
  }

  protected accountAge(): string {
    const since = this.user()?.fechaRegistro;
    if (!since) return '0 días';

    const days = Math.ceil(Math.abs(Date.now() - new Date(since).getTime()) / (1000 * 60 * 60 * 24));
    if (days < 30) return `${days} ${days === 1 ? 'día' : 'días'}`;
    if (days < 365) {
      const months = Math.floor(days / 30);
      return `${months} ${months === 1 ? 'mes' : 'meses'}`;
    }
    const years = Math.floor(days / 365);
    return `${years} ${years === 1 ? 'año' : 'años'}`;
  }

  /** Fecha en español; con la hora cuando se pide */
  protected longDate(value: string | null | undefined, withTime = false): string {
    const date = new Date(value ?? '');
    if (!value || isNaN(date.getTime())) return '';

    return date.toLocaleDateString('es-EC', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      ...(withTime && { hour: '2-digit', minute: '2-digit' })
    });
  }

  protected explainPoints(): void {
    const { puntosPorDolar, puntosBienvenida } = this.pricing.rates();
    alert(
      `💰 ¿Cómo ganar puntos?\n\n` +
        `🎬 Por cada dólar que gastes: ${puntosPorDolar} punto\n` +
        `🎁 Puntos de bienvenida: ${puntosBienvenida} puntos\n\n` +
        `¡Compra entradas y productos del bar para acumular puntos!`
    );
  }
}
