import { Component, ChangeDetectionStrategy, inject } from '@angular/core';
import { AuthSession, RegistroUsuario } from '../../../core/auth/auth-session';
import { Router, RouterLink } from '@angular/router';
import { Toaster } from '../../../shared/toast/toaster';
import { PasswordResetApi } from '../password-reset-api';
import { ReactiveFormsModule, FormsModule } from '@angular/forms';

@Component({
  selector: 'app-register',
  templateUrl: './register.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrls: ['./register.css'],
  imports: [ReactiveFormsModule, FormsModule, RouterLink]
})
export class Register {
  private authService = inject(AuthSession);
  private router = inject(Router);
  private toastService = inject(Toaster);
  private passwordResetService = inject(PasswordResetApi);

  registerData: RegistroUsuario = {
    nombre: '',
    email: '',
    password: '',
    confirmarPassword: ''
  };
  mensajeError = '';
  mensajeExito = '';
  mostrarPassword = false;
  mostrarConfirmPassword = false;
  aceptarTerminos = false;
  cargando = false;

  // VALIDACIÓN DE EMAIL
  validarEmailAvanzado(email: string): { valid: boolean; message: string } {
    if (!email.trim()) {
      return { valid: false, message: 'El email es requerido' };
    }
    const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
    if (!emailRegex.test(email)) {
      return { valid: false, message: 'Ingresa un email válido (ejemplo: usuario@dominio.com)' };
    }
    return { valid: true, message: 'Email válido' };
  }

  // VALIDACIÓN DE NOMBRE
  validarNombre(nombre: string): { valid: boolean; message: string } {
    if (!nombre.trim()) {
      return { valid: false, message: 'El nombre es requerido' };
    }
    if (nombre.trim().length < 2) {
      return { valid: false, message: 'El nombre debe tener al menos 2 caracteres' };
    }
    if (!/^[a-zA-ZáéíóúÁÉÍÓÚñÑ\s]+$/.test(nombre)) {
      return { valid: false, message: 'El nombre solo puede contener letras y espacios' };
    }
    if (nombre.trim().split(' ').length < 2) {
      return { valid: false, message: 'Ingresa tu nombre completo (nombre y apellido)' };
    }
    return { valid: true, message: 'Nombre válido' };
  }

  onRegister() {
    this.cargando = true;
    this.mensajeError = '';

    // Validar nombre
    const nombreValidation = this.validarNombre(this.registerData.nombre);
    if (!nombreValidation.valid) {
      this.toastService.showWarning(nombreValidation.message);
      this.cargando = false;
      return;
    }

    // Validar email
    const emailValidation = this.validarEmailAvanzado(this.registerData.email);
    if (!emailValidation.valid) {
      this.toastService.showWarning(emailValidation.message);
      this.cargando = false;
      return;
    }

    // Validar contraseña
    if (!this.passwordResetService.validatePasswordStrength(this.registerData.password).valid) {
      this.toastService.showWarning('Usa una contraseña de entre 8 y 72 caracteres');
      this.cargando = false;
      return;
    }

    // Validar que las contraseñas coincidan
    if (this.passwordsNoCoinciden()) {
      this.toastService.showWarning('Las contraseñas no coinciden');
      this.cargando = false;
      return;
    }

    // Validar términos
    if (!this.aceptarTerminos) {
      this.toastService.showWarning('Debes aceptar los términos y condiciones');
      this.cargando = false;
      return;
    }

    //  PROCESAR REGISTRO - MÉTODO PARA USAR OBSERVABLE
    this.authService.register(this.registerData).subscribe({
      next: (response) => {
        if (response.success) {
          this.toastService.showSuccess(response.message || '¡Cuenta creada exitosamente! 🎉');
          this.mensajeExito = response.message || '¡Cuenta creada exitosamente!';

          // La sesión ya queda abierta: sigue donde estaba
          const destino = localStorage.getItem('redirectUrl') || '/home';
          localStorage.removeItem('redirectUrl');
          this.router.navigateByUrl(destino);
        } else {
          this.toastService.showError(response.message || 'Error al crear la cuenta');
          this.mensajeError = response.message || 'Error al crear la cuenta';
        }

        this.cargando = false;
      },
      error: (error) => {
        console.error('Error en registro:', error);
        this.toastService.showError('Error de conexión. Intenta de nuevo.');
        this.mensajeError = 'Error de conexión. Intenta de nuevo.';
        this.cargando = false;
      }
    });
  }

  passwordsNoCoinciden(): boolean {
    return this.registerData.password !== this.registerData.confirmarPassword;
  }

  togglePassword() {
    this.mostrarPassword = !this.mostrarPassword;
  }

  toggleConfirmPassword() {
    this.mostrarConfirmPassword = !this.mostrarConfirmPassword;
  }
}
