/** Comprobaciones de los formularios de acceso. La última palabra la tiene el servidor */

export const isValidEmail = (email: string): boolean => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

/** Lo que impide registrarse con ese correo, si algo lo impide */
export function emailProblem(email: string): string | null {
  if (!email.trim()) return 'El email es requerido';
  if (!/^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(email)) {
    return 'Ingresa un email válido (ejemplo: usuario@dominio.com)';
  }
  return null;
}

export function nameProblem(name: string): string | null {
  if (!name.trim()) return 'El nombre es requerido';
  if (name.trim().length < 2) return 'El nombre debe tener al menos 2 caracteres';
  if (!/^[a-zA-ZáéíóúÁÉÍÓÚñÑ\s]+$/.test(name)) return 'El nombre solo puede contener letras y espacios';
  if (name.trim().split(' ').length < 2) return 'Ingresa tu nombre completo (nombre y apellido)';
  return null;
}

export interface PasswordStrength {
  strength: string;
  color: string;
  percentage: number;
  valid: boolean;
}

const STRENGTH_CHECKS = [/.{8,}/, /[A-Z]/, /[a-z]/, /\d/, /[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]/];

/** La fortaleza es orientativa. Para ser válida basta con lo que pide el servidor: de 8 caracteres a 72 bytes */
export function passwordStrength(password: string): PasswordStrength {
  if (!password) return { strength: '', color: '', percentage: 0, valid: false };

  const score = STRENGTH_CHECKS.filter((check) => check.test(password)).length;
  const percentage = (score / STRENGTH_CHECKS.length) * 100;
  const valid = password.length >= 8 && new TextEncoder().encode(password).length <= 72;

  if (score <= 2) return { strength: 'Débil', color: 'danger', percentage, valid };
  if (score <= 3) return { strength: 'Regular', color: 'warning', percentage, valid };
  if (score <= 4) return { strength: 'Buena', color: 'info', percentage, valid };
  return { strength: 'Muy Segura', color: 'success', percentage, valid };
}
