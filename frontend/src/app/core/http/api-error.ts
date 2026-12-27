import { HttpErrorResponse } from '@angular/common/http';

/** Cuerpo de un fallo de la API */
export interface ApiErrorBody {
  code: string;
  error: string;
  fields?: { field: string; message: string }[];
  message?: string;
}

export const apiError = (error: unknown): Partial<ApiErrorBody> => (error as HttpErrorResponse)?.error ?? {};

/** El motivo que da el servidor, o el texto de respaldo */
export const errorMessage = (error: unknown, fallback: string): string => {
  const body = apiError(error);
  return body.message || body.error || fallback;
};
