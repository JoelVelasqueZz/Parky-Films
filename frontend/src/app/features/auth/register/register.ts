import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';

import { AuthSession } from '../../../core/auth/auth-session';
import { Toaster } from '../../../shared/toast/toaster';
import { emailProblem, nameProblem, passwordStrength } from '../validation';

@Component({
  selector: 'app-register',
  templateUrl: './register.html',
  styleUrl: './register.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, RouterLink]
})
export class Register {
  private auth = inject(AuthSession);
  private router = inject(Router);
  private toaster = inject(Toaster);

  protected readonly name = signal('');
  protected readonly email = signal('');
  protected readonly password = signal('');
  protected readonly confirmation = signal('');
  protected readonly acceptTerms = signal(false);
  protected readonly adult = signal(false);
  protected readonly showPassword = signal(false);
  protected readonly showConfirmation = signal(false);
  protected readonly loading = signal(false);
  protected readonly errorText = signal('');
  protected readonly successText = signal('');
  protected readonly mismatch = computed(() => this.password() !== this.confirmation());

  protected createAccount(): void {
    this.errorText.set('');

    const problem = this.problem();
    if (problem) {
      this.toaster.showWarning(problem);
      return;
    }

    this.loading.set(true);
    this.auth
      .register({
        nombre: this.name(),
        email: this.email(),
        password: this.password(),
        confirmarPassword: this.confirmation(),
        aceptaTerminos: this.acceptTerms(),
        mayorDe15: this.adult()
      })
      .subscribe(({ success, message }) => {
        this.loading.set(false);
        if (!success) {
          this.errorText.set(message);
          return;
        }

        this.successText.set(message);

        // La sesión ya queda abierta: sigue donde estaba
        const destination = localStorage.getItem('redirectUrl') || '/home';
        localStorage.removeItem('redirectUrl');
        this.router.navigateByUrl(destination);
      });
  }

  /** Lo que impide crear la cuenta, si algo lo impide */
  private problem(): string | null {
    return (
      nameProblem(this.name()) ??
      emailProblem(this.email()) ??
      (!passwordStrength(this.password()).valid ? 'Usa una contraseña de entre 8 y 72 caracteres' : null) ??
      (this.mismatch() ? 'Las contraseñas no coinciden' : null) ??
      (!this.acceptTerms() ? 'Debes aceptar los términos y condiciones' : null) ??
      (!this.adult() ? 'Debes declarar que tienes 15 años o más' : null)
    );
  }
}
