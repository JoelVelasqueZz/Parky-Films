import { HttpErrorResponse } from '@angular/common/http';

/** Cuerpo de un fallo de la API */
export interface ApiErrorBody {
  code: string;
  error: string;
  fields?: { field: string; message: string }[];
  message?: string;
}

export const apiError = (error: unknown): Partial<ApiErrorBody> => (error as HttpErrorResponse)?.error ?? {};

/** El motivo que da el servidor, o el texto de respaldo. Ante un fallo interno, el de respaldo dice más */
export const errorMessage = (error: unknown, fallback: string): string => {
  const body = apiError(error);
  return body.code === 'INTERNAL_ERROR' ? fallback : body.message || body.error || fallback;
};

/** Para un formulario rechazado: el primer campo que falla dice más que el motivo general */
export const rejectionReason = (error: unknown, fallback: string): string =>
  apiError(error).fields?.[0]?.message || errorMessage(error, fallback);
