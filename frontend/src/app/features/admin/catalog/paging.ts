import { computed, linkedSignal, Signal, signal } from '@angular/core';

/**
 * Reparte una lista filtrada en páginas. La página abierta se conserva mientras exista;
 * si desaparece, se pasa a la última o a la primera según `fallback`
 */
export function paging<T>(items: Signal<T[]>, fallback: 'last' | 'first' = 'last') {
  const perPage = signal(10);
  const totalPages = computed(() => Math.ceil(items().length / perPage()));
  const page = linkedSignal<number, number>({
    source: totalPages,
    computation: (total, previous) => {
      const current = previous?.value ?? 1;
      if (current <= total) return current;
      return fallback === 'first' ? 1 : Math.max(1, total);
    }
  });

  return {
    perPage,
    page,
    totalPages,
    items: computed(() => items().slice((page() - 1) * perPage(), page() * perPage())),
    /** «1-10 de 23» */
    range: computed(() => {
      const total = items().length;
      if (total === 0) return '0-0 de 0';
      return `${(page() - 1) * perPage() + 1}-${Math.min(page() * perPage(), total)} de ${total}`;
    })
  };
}
