import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';

import { apiError } from '../../../core/http/api-error';
import { Toaster } from '../../../shared/toast/toaster';
import { PasswordResetApi } from '../password-reset-api';
import { passwordStrength } from '../validation';

@Component({
  selector: 'app-reset-password',
  templateUrl: './reset-password.html',
  styleUrl: './reset-password.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, RouterLink]
})
export class ResetPassword implements OnInit {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private resetApi = inject(PasswordResetApi);
  private toaster = inject(Toaster);

  private token = '';
  /** Se comprueba el enlace, y según eso se pide la contraseña nueva o se avisa de que ya no sirve */
  protected readonly step = signal<'checking' | 'invalid' | 'form' | 'done'>('checking');
  protected readonly email = signal('');
  protected readonly password = signal('');
  protected readonly confirmation = signal('');
  protected readonly errorText = signal('');
  protected readonly loading = signal(false);
  protected readonly showPassword = signal(false);
  protected readonly showConfirmation = signal(false);
  protected readonly strength = computed(() => passwordStrength(this.password()));
  protected readonly mismatch = computed(
    () => this.confirmation().length > 0 && this.password() !== this.confirmation()
  );

  ngOnInit(): void {
    this.token = this.route.snapshot.paramMap.get('token') || '';

    if (!this.token) {
      this.toaster.showError('Token de recuperación inválido');
      this.router.navigate(['/login']);
      return;
    }

    this.resetApi.validateToken(this.token).subscribe({
      next: ({ email }) => {
        this.email.set(email);
        this.step.set('form');
      },
      error: (error) => {
        console.error('Error validando token:', error);
        this.step.set('invalid');
      }
    });
  }

  protected save(): void {
    this.errorText.set('');

    const problem = this.problem();
    if (problem) {
      this.errorText.set(problem);
      return;
    }

    this.loading.set(true);
    this.resetApi.reset(this.token, this.password(), this.confirmation()).subscribe({
      next: () => {
        this.loading.set(false);
        this.step.set('done');
        setTimeout(() => this.router.navigate(['/login']), 3000);
      },
      error: (error) => {
        console.error('Error restableciendo contraseña:', error);
        this.loading.set(false);
        this.errorText.set(apiError(error).error || 'Error al restablecer la contraseña');
      }
    });
  }

  private problem(): string | null {
    if (!this.password() || !this.confirmation()) return 'Escribe y repite la contraseña.';
    if (this.password() !== this.confirmation()) return 'Las contraseñas no coinciden.';
    return this.strength().valid ? null : 'Usa entre 8 y 72 caracteres.';
  }
}
