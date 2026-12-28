/** Forma de toda respuesta correcta de la API. `pagination` solo llega en las listas paginadas. */
export interface ApiResponse<T> {
  data: T;
  pagination?: { page: number; limit: number; total: number; totalPages?: number };
}
